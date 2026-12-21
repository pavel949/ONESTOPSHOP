import { savedCancellation } from '../domain/savedCancellation';
import {RentalRecords} from './RentalRecords';
import { incidentKinds } from '../domain/direct';
import {DeliveryPointLink} from './DeliveryPointLink';
import { paymentReference } from "../domain/paymentReference";
import React, { useState } from 'react';
import type { DirectAction, DirectCommand, DirectOrder, DirectRole } from '../domain/direct';
import { useLanguage } from '../i18n';
import { usePaymentRails } from '../services/paymentRails';

type Props = {
  role: DirectRole;
  rows: DirectOrder[];
  run: (command: DirectCommand) => Promise<void>;
};

const cents = (value: number) => Math.round(value * 100);
const balance = (row: DirectOrder) => (cents(row.commissionUsd) - cents(row.collectedUsd)) / 100;
const money = (amount: number) => (Number.isFinite(amount) ? amount.toFixed(2) + ' USD' : '—');
const button =
  'min-h-11 rounded-lg border border-teal-800 px-3 py-2 font-semibold text-teal-900 disabled:opacity-50';
const field = 'block mt-1 w-full rounded-lg border border-slate-400 bg-white p-2 text-base';

function actions(role: DirectRole, row: DirectOrder): DirectAction[] {
  const { status, dispute, claim } = row;
  const needsConsent = row.rental && !!row.depositUsd && !row.depositAgreedAt;
  const outstanding = row.rental && !!row.depositUsd && !row.depositReturnedAt;
  if (dispute) {
    if (role === 'buyer' && row.incident?.proposedDate) return ['reschedule'];
    if (role !== 'admin') return [];
    if (row.incident && status === 'accepted') return ['resolve', 'cancel'];
    return status === 'received' || status === 'completed' ? ['resolve', 'refund'] : ['resolve'];
  }
  if (outstanding && row.deduction && !row.deduction.acceptedAt && !row.deduction.declinedAt &&
      ['received','completed'].includes(status) && role !== 'admin') {
    return role === 'buyer' ? ['acceptDeduction','declineDeduction','dispute'] : [];
  }
  if (role === 'buyer') {
    if (status === 'requested') return ['cancel'];
    if (status === 'accepted' && row.rental) return needsConsent ? ['agreeDeposit', 'cancel'] : ['cancel'];
    if (status === 'received') return ['dispute'];
    if (status === 'completed') return outstanding ? ['dispute'] : ['approve', 'dispute'];
  }
  if (role === 'supplier') {
    if (status === 'requested') return ['accept', 'cancel'];
    if (status === 'accepted') return needsConsent ? ['cancel'] : ['receive', 'cancel'];
    if (status === 'received' && row.pickup && !row.dropoff?.signedAt) return [];
    if (status === 'received') return outstanding ? ['complete', 'returnDeposit'] : ['complete'];
    if (status === 'completed' && outstanding) return ['returnDeposit'];
    if (status === 'approved' && balance(row) > 0 && !claim) return ['claim'];
  }
  if (role === 'admin') {
    if (status === 'requested' || status === 'accepted') return ['cancel'];
    if (status === 'received' || status === 'completed') return ['refund'];
    if (status === 'approved' && balance(row) > 0) {
      if (claim) return ['collect', 'reject'];
      if (
        row.dueAt &&
        Date.parse(row.dueAt) <= Date.now() &&
        (!row.lastReminderAt || Date.now() - Date.parse(row.lastReminderAt) >= 86400000)
      )
        return ['collect', 'remind'];
      return ['collect'];
    }
  }
  return [];
}

function CommissionBank({ order }: { order: DirectOrder }) {
  const { t } = useLanguage();
  const { bankWire: bank, demo } = usePaymentRails();
  return (
    <details className="rounded-lg bg-teal-50 px-3">
      <summary className="cursor-pointer py-3 font-medium">
        {t('Банковские реквизиты для комиссии', 'Bank details for commission payments')}
      </summary>
      <div className="space-y-1 pb-3">
        {demo && <strong>{t('Тестовый режим. Не переводите деньги.', 'Demo mode. Do not send money.')}</strong>}
        {bank?.bankName && bank.accountName && bank.accountNumber && bank.swiftCode ? (
          <>
            <p>
              {t('Получатель', 'Beneficiary')} · {bank.accountName}
            </p>
            <p>
              {t('Банк', 'Bank')} · {bank.bankName}
            </p>
            <p>SWIFT · {bank.swiftCode}</p>
            <p>
              {t('Счёт', 'Account')} · {bank.accountNumber}
            </p>
            <p>
              {t('Назначение платежа', 'Transfer memo')} · {order.id}
            </p>
          </>
        ) : (
          <p>{t('Реквизиты недоступны. Обратитесь в поддержку.', 'Bank details unavailable. Contact support.')}</p>
        )}
      </div>
    </details>
  );
}

function OrderMessages({ row, run }: Pick<Props, 'run'> & { row: DirectOrder }) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const attempt = React.useRef('');
  const actors = {
    admin: t('Оператор', 'Operator'),
    buyer: t('Клиент', 'Buyer'),
    supplier: t('Поставщик', 'Supplier'),
  };
  const messages = row.messages ?? [];
  const open = !['approved', 'cancelled', 'refunded'].includes(row.status) && messages.length < 100;
  if (!open && !messages.length) return null;
  return (
    <details className="p-2 bg-slate-50 rounded-lg">
      <summary className="cursor-pointer py-2">
        {t('Переписка по заказу', 'Order messages')} · {messages.length}
      </summary>
      {messages.map((m) => (
        <div key={m.id} className="border-b py-2 whitespace-pre-wrap">
          <strong>{actors[m.sender]}</strong> · {new Date(m.at).toLocaleString()}
          <p>{m.text}</p>
        </div>
      ))}
      {open && (
        <div className="grid gap-2 py-2">
          <label>
            {t(
              'Уточните время и место. Сообщения видят клиент, поставщик и администраторы. Не отправляйте пароли, реквизиты карт и документы.',
              'Arrange a time and place. Buyer, supplier and admins can read messages. Omit passwords, card details and documents.',
            )}
            <textarea
              className={field}
              disabled={busy}
              maxLength={500}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                attempt.current = '';
              }}
            />
          </label>
          <button
            type="button"
            className={button}
            disabled={busy || !text.trim()}
            onClick={async () => {
              setFailed(false);
              setBusy(true);
              try {
                attempt.current ||= crypto.randomUUID();
                await run({ id: row.id, action: 'message', messageId: attempt.current, reason: text.trim() });
                setText('');
                attempt.current = '';
              } catch {
                setFailed(true);
              } finally {
                setBusy(false);
              }
            }}
          >
            {t('Отправить сообщение', 'Send message')}
          </button>
          {failed && (
            <p role="alert">{t('Обновите заказы и проверьте, появилось ли сообщение в переписке.', 'Check delivery and refresh orders.')}</p>
          )}
        </div>
      )}
    </details>
  );
}

function OrderCard({
  row,
  role,
  run,
}: Omit<Props, 'rows'> & {
  row: DirectOrder & { cancelReason?: string; resolution?: string; rejection?: string };
}) {
  const { t, lang } = useLanguage();
  const [chosen, setAction] = useState<DirectAction>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const due = balance(row);
  const allowed = actions(role, row);
  const attempt = React.useRef<string | undefined>(undefined);
  const selectedCase = React.useRef<string | undefined>(undefined);
  // The card stays mounted while the order changes, so typed messages and the open chat survive a
  // background refresh. A change of state closes a form that no longer applies.
  const version = JSON.stringify([row.status, row.dispute, row.claim, row.collectedUsd, row.lastReminderAt]);
  React.useEffect(() => {
    attempt.current = undefined;
    setError('');
  }, [version]);
  if (role==='supplier' && allowed.includes('returnDeposit') && row.dropoff?.signedAt && !row.deduction)
    allowed.push('proposeDeduction');
  const choices = row.rentalKind ? incidentKinds[row.rentalKind] : [];
  if (role !== 'admin' && choices.length && !row.dispute && ['accepted', 'received', 'completed'].includes(row.status)) {
    allowed.push('incident');
  }
  // An action chosen before a refresh is dropped once the order no longer allows it.
  const action = chosen && allowed.includes(chosen) ? chosen : undefined;
  const descriptions = {
    weather: t('Выход в море небезопасен из-за погоды', 'Unsafe sailing conditions'),
    damage: t('Повреждение имущества', 'Property damage'),
    insurance: t('Страховой случай', 'Insurance incident'),
    guest: t('Проблема с заселением или проживанием', 'Check-in or stay issue'),
  };
  const labels: Record<DirectAction, string> = {
    proposeDeduction: t('Предложить удержание из залога','Propose a deposit deduction'),
    acceptDeduction: t('Согласовать удержание','Accept deduction'),
    declineDeduction: t('Отклонить удержание','Decline deduction'),
    inspect: t('Осмотр', 'Inspection'),
    signInspection: t('Подтвердить осмотр','Confirm inspection'),
    crew: t('Экипаж','Crew'),
    message: t('Сообщение', 'Message'),
    accept: t('Принять заказ', 'Accept order'),
    agreeDeposit: t('Согласовать залог', 'Agree to deposit'),
    returnDeposit: t('Зарегистрировать возврат залога', 'Record deposit return'),
    cancel: t('Отменить заказ', 'Cancel order'),
    receive: t('Подтвердить получение оплаты', 'Record payment received'),
    complete: t('Отметить услугу как оказанную', 'Service provided'),
    approve: t('Подтвердить получение услуги', 'Confirm service received'),
    reschedule: t('Согласиться на перенос', 'Accept date change'),
    incident: t('Сообщить о проблеме с арендой', 'Report a rental issue'),
    dispute: t('Открыть спор', 'Open dispute'),
    resolve: t('Закрыть спор без возврата', 'Resolve without refund'),
    refund: t('Зарегистрировать полный возврат', 'Record full refund'),
    claim: t('Сообщить об уплате комиссии', 'Report commission payment'),
    collect: t('Подтвердить поступление комиссии', 'Record commission received'),
    reject: t('Отклонить уведомление об оплате', 'Reject payment notice'),
    remind: t('Напомнить о комиссии', 'Send commission reminder'),
  };
  const statuses: Record<DirectOrder['status'], string> = {
    requested: t('Поставщик ещё не принял заказ', 'Awaiting acceptance'),
    accepted: row.rental && row.depositUsd && !row.depositAgreedAt
      ? t('Заказ принят. Клиенту нужно согласовать залог', 'Accepted, awaiting customer consent to deposit')
      : t('Заказ принят. Ждём подтверждения оплаты от поставщика', 'Accepted, awaiting direct payment'),
    received: t('Поставщик подтвердил получение денег', 'Supplier confirmed payment'),
    completed: t('Поставщик выполнил заказ. Ждём подтверждения клиента', 'Delivered, awaiting customer approval'),
    approved: t('Услуга принята клиентом', 'Delivery accepted'),
    cancelled: t('Отменён', 'Cancelled'),
    refunded: t('Возврат зарегистрирован', 'Refund recorded'),
  };
  const reasonRequired =
    action === 'proposeDeduction' || action === 'incident' || action === 'cancel' || action === 'dispute' || action === 'resolve' || action === 'reject';
  const deposit = row.depositUsd ?? 0;
  const full = action === 'receive' || action === 'refund' || action === 'returnDeposit';
  const netDeposit = (cents(deposit) - (row.deduction?.acceptedAt ? row.deduction.cents : 0))/100;
  const expected = action === 'returnDeposit' ? netDeposit :
    row.amountUsd + (action === 'refund' && row.depositReturnedAt ? (row.retainedCents??0)/100 : deposit);
  const monetary = full || action === 'claim' || action === 'collect';
  const claim = action === 'collect' ? row.claim : undefined;
  const when = (date: string) =>
    Number.isFinite(Date.parse(date)) ? new Date(date).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US') : '—';

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !action || !allowed.includes(action)) return;
    const data = new FormData(event.currentTarget);
    const cmd: DirectCommand = { id: row.id, action };
    if (selectedCase.current !== row.incident?.id) {
      setAction(undefined);
      return setError(t('Обращение изменилось. Проверьте заказ.', 'Case changed. Review the order.'));
    }
    if (action === 'incident') {
      attempt.current ??= crypto.randomUUID();
      cmd.incidentId = attempt.current;
      if (data.get('proposedDate')) cmd.proposedDate = String(data.get('proposedDate'));
      if(data.get('proposedUsd')) cmd.proposedUsd = Number(data.get('proposedUsd'));
      cmd.incidentKind = choices.find(kind => kind === data.get('incidentKind'));
    } else if (row.incident) cmd.incidentId = row.incident.id;
    if (action === 'reschedule') {
      cmd.proposedDate = row.incident?.proposedDate;
      cmd.proposedUsd = row.incident?.proposedUsd;
    }
    if (action === 'proposeDeduction') {
      const value = String(data.get('deduction')).replace(',','.');
      if (!/^\d+(\.\d{1,2})?$/.test(value) || cents(Number(value))<=0 || cents(Number(value))>=cents(deposit))
        return setError(t('Укажите сумму меньше залога с точностью до цента.','Enter an amount below the deposit, to the cent.'));
      cmd.deductionCents = cents(Number(value));
    }
    if (action==='acceptDeduction'||action==='declineDeduction') cmd.deductionCents=row.deduction?.cents;
    if (action === 'accept' && row.rental) {
      const raw = String(data.get('deposit') ?? '').trim();
      if (!/^\d{1,7}$/.test(raw) || Number(raw) > 1_000_000) {
        return setError(t('Укажите залог от 0 до 1 000 000 USD без центов.', 'Enter 0–1,000,000 USD in whole dollars.'));
      }
      cmd.depositUsd = Number(raw);
    }
    if (action === 'agreeDeposit') cmd.depositUsd = deposit;
    if (reasonRequired) {
      const reason = String(data.get('reason') ?? '').trim();
      if (reason.length < 5 || reason.length > 500)
        return setError(t('Введите от 5 до 500 символов.', 'Enter 5 to 500 characters.'));
      cmd.reason = reason;
    }
    if (monetary) {
      const reference = paymentReference(data.get('reference'));
      const input = String(data.get('amount') ?? '')
        .trim()
        .replace(',', '.');
      const value = Number(input);
      if (!reference) {
        return setError(
          t(
            'Проверьте номер документа. Используйте только символы, указанные в подсказке.',
            'Check the document number and allowed characters.',
          ),
        );
      }
      if (
        !/^\d+(\.\d{1,2})?$/.test(input) ||
        !Number.isSafeInteger(cents(value)) ||
        cents(value) <= 0 ||
        (full ? cents(value) !== cents(expected) : !(cents(value) <= cents(due))) ||
        (claim && (reference !== claim.reference || cents(value) !== cents(claim.amountUsd)))
      ) {
        return setError(
          t('Сверьте сумму и номер операции с платёжным документом.', 'Check amount and reference against the document.'),
        );
      }
      cmd.reference = reference;
      cmd.amountUsd = value;
    }
    setBusy(true);
    setError('');
    try {
      await run(cmd);
      attempt.current = undefined;
      setSaved(true);
      setAction(undefined);
    } catch {
      setError(
        t(
          'Не удалось подтвердить действие. Обновите данные и проверьте статус заказа, прежде чем повторить попытку.',
          'Action not confirmed. Refresh and check the status before retrying.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article id={'direct-'+row.id} tabIndex={-1} className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm [overflow-wrap:anywhere]">
      {row.rentalTerms && <p className="text-sm text-slate-700">{savedCancellation(row.rentalTerms, lang === 'ru')}</p>}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="font-semibold">{row.title}</h4>
        <strong className="tabular-nums">{money(row.amountUsd)}</strong>
      </div>
      <p className="text-xs text-slate-600">
        {row.date}{row.endDate && ' — ' + row.endDate} · {t('Количество', 'Quantity')} {row.quantity} · {t('Заказ', 'Order')} {row.id}
      </p>
      <p className="font-medium text-teal-900">{statuses[row.status]}</p>
      {row.status === 'requested' && row.holdExpiresAt && (
        <p>{t('Срок принятия заказа', 'Supplier acceptance deadline')} · {new Date(row.holdExpiresAt).toLocaleString()}</p>
      )}
      {row.expiredAt && <p>{t('Поставщик не принял заказ вовремя. Резерв снят.', 'Acceptance expired and the hold was released.')}</p>}
      {row.rental && row.depositUsd !== undefined && (
        <section className="space-y-1 rounded-lg bg-teal-50 p-3 text-teal-950">
          <p>{t('Аренда', 'Rent')} · {money(row.amountUsd)}</p>
          <p>{t('Возвратный залог', 'Refundable deposit')} · {money(deposit)}</p>
          {row.depositAgreedAt && <p>{t('Залог согласован', 'Deposit agreed')} · {when(row.depositAgreedAt)}</p>}
          {row.status === 'accepted' && (
            <p>
              {deposit > 0 && !row.depositAgreedAt
                ? t('Сначала согласуйте залог. Аренда и залог', 'Agree on the deposit before payment. Total including rent')
                : t('К оплате поставщику одним платежом', 'Single payment to supplier')}
              {' · '}{money(row.amountUsd + deposit)}
            </p>
          )}
          {row.receivedTotalUsd !== undefined && <p>{t('Поставщик получил', 'Supplier received')} · {money(row.receivedTotalUsd)}</p>}
          {row.deduction && <div className="rounded-lg bg-white p-3">
            <p>{t('Предложенное удержание','Proposed deduction')} · {money(row.deduction.cents/100)}</p>
            <p>{row.deduction.reason}</p>
            <p>{row.deduction.declinedAt ? t('Отклонено клиентом','Declined by guest') :
              row.deduction.acceptedAt ? t('Согласовано клиентом','Accepted by guest') : t('Ждём решения клиента','Awaiting guest decision')}</p>
            {row.retainedRefundReference ? <p>{t('Удержание возвращено вместе с арендной платой','Deduction refunded with the rental payment')}</p> :
            <p>{t('Остаток залога при согласии','Deposit returned if agreed')} · {money(row.deduction.declinedAt ? deposit : (cents(deposit)-row.deduction.cents)/100)}</p>}
          </div>}
          {row.depositReturnedAt ? (
            <p>{t('Возврат залога зарегистрирован', 'Deposit return recorded')} · {money(netDeposit)} · {when(row.depositReturnedAt)}</p>
          ) : row.depositReceivedAt ? (
            <p>{t('Подтвердить получение услуги можно после возврата залога. Если деньги не поступили, откройте спор.',
              'Acceptance requires a recorded deposit return. Open a dispute if the money has not arrived.')}</p>
          ) : null}
          {row.refundedTotalUsd !== undefined && <p>{t('Сумма полного возврата', 'Full refund amount')} · {money(row.refundedTotalUsd)}</p>}
        </section>
      )}
      {role === 'admin' && (
        <p className="text-xs">
          {t('Клиент', 'Customer')} · {row.buyerId}
          <br />
          {t('Поставщик', 'Supplier')} · {row.supplierId}
        </p>
      )}
      {role !== 'buyer' && ['requested', 'accepted', 'received', 'completed'].includes(row.status) && (
        <p>
          {t('Комиссия после приёмки заказа', 'Fee on acceptance')} · {money(row.commissionUsd)} · {row.termDays ?? 7}{' '}
          {t('дн. на перечисление', 'days to remit')}
        </p>
      )}
      <RentalRecords row={row} role={role} run={run} />
      <OrderMessages row={row} run={run} />
      {row.deliveryAddress && <p className="break-words">{t('Адрес', 'Address')} · {row.deliveryAddress}</p>}
      <DeliveryPointLink point={row.deliveryPoint} />
      {row.notes && <p className="whitespace-pre-wrap">{row.notes}</p>}
      {row.status === 'cancelled' && row.cancelReason && (
        <p>
          {t('Причина отмены', 'Cancellation reason')} · {row.cancelReason}
        </p>
      )}
      {!row.dispute && row.resolution && (
        <p>
          {t('Решение по спору', 'Dispute resolution')} · {row.resolution}
        </p>
      )}
      {row.dispute && (
        <div className="rounded-lg bg-amber-50 p-3 text-amber-950">
          <strong>{t('Заказ приостановлен до решения по спору.', 'Dispute open. Order on hold.')}</strong>
          {row.incident && (
            <p>{descriptions[row.incident.kind]} · {new Date(row.incident.openedAt).toLocaleString()}
              {' '}{t('Заказ приостановлен до решения администратора. Сумма залога не изменилась.',
                'Order on hold pending admin review. Deposit unchanged.')}</p>
          )}
          {row.incident?.proposedDate && <p>{t('Предложена новая дата выхода', 'Proposed sailing date')} · {row.incident.proposedDate} · {money(row.incident.proposedUsd ?? row.amountUsd)}</p>}
          <p>{row.dispute}</p>
        </div>
      )}
      {role !== 'buyer' && row.status === 'approved' && (
        <div className="space-y-2 rounded-lg bg-slate-50 p-3 tabular-nums">
          <p>
            {t('Комиссия', 'Commission')} · {money(row.commissionUsd)}
          </p>
          <p>
            {t('Получено платформой', 'Received by platform')} · {money(row.collectedUsd)}
          </p>
          <strong>
            {t('Остаток', 'Balance')} · {money(due)}
          </strong>
          {due > 0 && row.dueAt && (
            <p className={Date.parse(row.dueAt) < Date.now() ? 'font-medium text-rose-800' : ''}>
              {t('Срок уплаты', 'Due')} · {when(row.dueAt)}
            </p>
          )}
          {row.lastReminderAt && (
            <p>
              {t('Последнее напоминание', 'Last reminder')} · {when(row.lastReminderAt)}
            </p>
          )}
          {row.rejection && !row.claim && due > 0 && (
            <p>
              {t('Причина предыдущего отказа', 'Previous rejection reason')} · {row.rejection}
            </p>
          )}
          {row.claim && (
            <p className="font-semibold text-amber-900">
              {t('Проверяем платёж. Не переводите деньги повторно.', 'Payment under review. Do not pay again.')}{' '}
              {money(row.claim.amountUsd)} · {row.claim.reference}
            </p>
          )}
          {!!row.payments?.length && (
            <details>
              <summary className="cursor-pointer py-2">{t('Поступления комиссии', 'Commission receipts')}</summary>
              {row.payments.map((p) => (
                <p key={p.reference}>
                  {when(p.at)} · {money(p.amountUsd)} · {p.reference}
                </p>
              ))}
            </details>
          )}
          {role === 'supplier' && allowed.includes('claim') && <CommissionBank order={row} />}
        </div>
      )}
      {!action && (
        <div className="flex flex-wrap gap-2">
          {allowed.map((key) => (
            <button
              type="button"
              key={key}
              className={button}
              disabled={busy}
              onClick={() => {
                selectedCase.current = row.incident?.id;
                setAction(key);
                setSaved(false);
                setError('');
              }}
            >
              {labels[key]}
            </button>
          ))}
        </div>
      )}
      {action && allowed.includes(action) && (
        <form key={action} className="space-y-3 rounded-xl bg-slate-50 p-3" onSubmit={submit}>
          <h5 className="font-semibold">{labels[action]}</h5>
          {action === 'incident' && (
            <label className="block">
              {t('Что произошло?', 'What happened?')}
              <select className="block w-full border p-2" name="incidentKind" required>
                {choices.map(kind => <option key={kind} value={kind}>{descriptions[kind]}</option>)}
              </select>
              {t('Заказ приостановим до решения администратора. Подробности увидит и вторая сторона. Не указывайте личные данные. По страховке отдельно свяжитесь со страховщиком.',
                'Processing will pause for admin review. Both parties can see your description. Omit personal data. Contact your insurer separately for claims.')}
            </label>
          )}
          {action === 'incident' && row.rentalKind === 'yacht' && role === 'supplier' && row.status !== 'completed' && (
            <label className="block">
              {t('Только для переноса из-за погоды. Предложите дату после текущей брони или оставьте поле пустым.',
                'Weather only. Offer a date after the current booking or leave blank.')}
              <input type="date" name="proposedDate" min={row.endDate} className="block border p-2" />
            </label>
          )}
          {action === 'incident' && row.rentalKind === 'yacht' && role === 'supplier' && row.status === 'accepted' &&
            <label className="block">{t('Новая стоимость всей аренды в USD без залога. Укажите только при изменении тарифа. Сумму сверим с каталогом.','New rental total in USD excluding deposit. Only for a changed rate. Checked against the catalog.')}
              <input className={field} type="number" min="1" step="1" name="proposedUsd" />
            </label>}
          {action === 'proposeDeduction' &&
            <label className="block">{t('Часть залога в USD по документам. Одно предложение на заказ. Удержание возможно только с согласия клиента.','Documented portion in USD. One proposal per order. Requires customer approval.')}
              <input className={field} name="deduction" inputMode="decimal" required />
            </label>}
          {action === 'acceptDeduction' && <p>{t('Согласовать удержание из залога? Поставщик вернёт остаток','Accept deduction? The supplier will return')} · {money((cents(deposit)-(row.deduction?.cents??0))/100)}</p>}
          {action === 'declineDeduction' && <p>{t('Удержания не будет. Поставщик должен вернуть весь залог.','No deduction. The supplier must return the full deposit.')}</p>}
          {action === 'reschedule' && <p>{t('Цена аренды после переноса','Rental price after rescheduling')} · {money(row.incident?.proposedUsd ?? row.amountUsd)}. </p>}
          {action === 'reschedule' && <p>{t('Перенести выход на указанную дату? Место проверим при подтверждении. Если дата занята или цена изменилась, исходная бронь сохранится.',
            'Move to the proposed date? We will check availability. If unavailable or repriced, your booking stays unchanged.')}</p>}
          {action === 'accept' && row.rental && (
            <label className="block">
              {t('Возвратный залог в USD без центов. Если залог не нужен, укажите 0.',
                'Refundable deposit in whole USD. Enter 0 for no deposit.')}
              <input className={field} type="number" min={0} max={1000000} step={1} required
                defaultValue={0} name="deposit" disabled={busy} />
            </label>
          )}
          {action === 'agreeDeposit' && (
            <p>{t('Соглашаюсь на возвратный залог в размере', 'I agree to a refundable deposit of')} {money(deposit)}.
              {' '}{t('Аренда и залог', 'Total including rent')} · {money(row.amountUsd + deposit)}.</p>
          )}
          {action === 'approve' && deposit > 0 && (
            <p>{t('Подтверждайте получение услуги после возврата согласованной суммы залога.',
              'Confirm only after receiving the agreed deposit balance.')}</p>
          )}
          {action === 'approve' && (
            <p>
              {t(
                'Подтверждайте только те услуги, которые получили. После подтверждения открыть спор здесь будет нельзя.',
                'Confirm only after delivery. You cannot open a dispute here after acceptance.',
              )}
            </p>
          )}
          {action === 'cancel' && (
            <p>
              {t(
                'Если заказ уже оплачен, обратитесь в поддержку.',
                'If payment was made, contact support instead.',
              )}
            </p>
          )}
          {action === 'complete' && (
            <p>
              {t(
                'Подтвердите, что услуга оказана в полном объёме.',
                'Confirm that the entire service was delivered.',
              )}
            </p>
          )}
          {action === 'resolve' && (
            <p>
              {t(
                'Работа по заказу продолжится. Возврат денег не будет зарегистрирован.',
                'Order processing will resume without recording a refund.',
              )}
            </p>
          )}
          {reasonRequired && (
            <label className="block">
              {t(
                'Опишите причину или решение в 5–500 символах. Не указывайте личные данные.',
                'Reason or decision, 5–500 characters. Omit personal data.',
              )}
              <textarea
                autoFocus
                required
                name="reason"
                minLength={5}
                maxLength={500}
                className={field}
                disabled={busy}
              />
            </label>
          )}
          {monetary && (
            <>
              <p>
                {t(
                  'Укажите данные операции, которую уже провели. При сохранении деньги не переводятся.',
                  'Enter a completed transaction. This form does not transfer money.',
                )}
              </p>
              <label className="block">
                {full || claim ? t('Точная сумма', 'Exact amount') : t('Максимальная сумма', 'Maximum amount')}
                {' · '}
                {money(full ? expected : (claim?.amountUsd ?? due))}
                <input
                  autoFocus
                  name="amount"
                  inputMode="decimal"
                  required
                  className={field}
                  disabled={busy}
                  placeholder={t('Сумма по документу, USD', 'Document amount, USD')}
                />
              </label>
              <label className="block">
                {t(
                  'Номер документа, 4–128 символов. Начните с латинской буквы или цифры.',
                  'Document reference, 4–128 characters. Start with a Latin letter or digit.',
                )}
                <span className="block text-xs">
                  {t('Допустимы латиница, цифры, пробел и', 'Use Latin letters, digits, spaces and')} ./_:-
                </span>
                <input
                  name="reference"
                  required
                  minLength={4}
                  maxLength={128}
                  className={field}
                  disabled={busy}
                  autoComplete="off"
                />
              </label>
            </>
          )}
          {error && (
            <p className="text-rose-800" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={busy}
              className="min-h-11 rounded-lg bg-teal-900 px-3 py-2 font-semibold text-white disabled:opacity-50"
            >
              {busy ? t('Сохранение…', 'Saving…') : t('Подтвердить', 'Confirm')}
            </button>
            <button type="button" className={button} disabled={busy} onClick={() => setAction(undefined)}>
              {t('Назад', 'Back')}
            </button>
          </div>
        </form>
      )}
      {saved && <p role="status">{t('Действие зарегистрировано.', 'Action recorded.')}</p>}
    </article>
  );
}

export default function DirectOrders({ role, rows, run }: Props) {
  const { t } = useLanguage();
  return (
    <section className="min-w-0 space-y-3">
      <h3 className="text-base font-semibold">
        {t('Заказы с прямой оплатой поставщику', 'Orders paid directly to suppliers')}
      </h3>
      <p className="text-sm text-slate-600">
        {t(
          'Клиент платит напрямую поставщику. Деньги за услугу на счёт платформы не поступают.',
          'The customer pays the supplier directly. The platform does not handle the service payment.',
        )}
      </p>
      {!rows.length && <p className="text-sm">{t('Заказов пока нет.', 'No orders yet.')}</p>}
      {rows.map((row) => (
        <div key={role + ':' + row.id}>
          <OrderCard role={role} row={row} run={run} />
        </div>
      ))}
    </section>
  );
}
