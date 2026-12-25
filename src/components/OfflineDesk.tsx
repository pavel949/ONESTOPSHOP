import { paymentCode } from '../domain/bankAccount';
import { workQueue, matchesEntry } from '../domain/manualDesk';
import React, { useEffect, useState } from 'react';
import type { OfflineRow } from '../../server/offline';
import { offlineSummary, offlineCsv } from '../domain/offlineReport';
import { formatThb } from '../domain/seasonRules';
import { authHeaders } from '../services/ledgerClient';

const usd = (v: number) => (v < 0 ? '—' : (v / 100).toFixed(2) + ' USD');
const button = 'rounded-ctl px-3 py-2 bg-brand text-white disabled:opacity-50';
const input = 'rounded-ctl border border-line p-2 max-w-full';
type Props = { account: string; t: (ru: string, en: string) => string; onRefresh: () => Promise<void> };
export default function OfflineDesk({ t, onRefresh, account }: Props) {
  const [rows, setRows] = useState<OfflineRow[]>();
  const [active, setActive] = useState<OfflineRow>();
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState('');
  const [queue, setQueue] = useState('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState(false);

  async function load() {
    setFailure(false);
    try {
      const res = await fetch('/api/ledger/offline-report', { headers: await authHeaders(), cache: 'no-store' });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (!Array.isArray(data)) throw Error();
      setRows(data);
    } catch {
      setRows(undefined);
      setFailure(true);
    }
  }
  useEffect(() => {
    setRows(undefined);
    setActive(undefined);
    void load();
    const refresh = () => {
      setActive(undefined);
      void load();
    };
    window.addEventListener('offline-ledger-updated', refresh);
    return () => window.removeEventListener('offline-ledger-updated', refresh);
  }, [account]);
  const total = offlineSummary(rows ?? [], month);
  const labels: Record<string, string> = {
    cash: t('Получено в кассу', 'Cash received'),
    bank: t('Получено на счёт', 'Bank receipts'),
    refunds: t('Возвращено', 'Refunds'),
    gmv: t('Выполнено и принято', 'Accepted volume'),
    earned: t('Заработанная комиссия', 'Earned commission'),
    sent: t('Выплаты за вычетом возмещений', 'Disbursed less recoveries'),
    held: t('Сейчас на удержании', 'Held now'),
    due: t('Начислено, включая споры', 'Due including holds'),
  };
  const states: Record<string, string> = {
    disputed: t('Спор', 'Disputed'),
    waiting: t('Ждём оплату', 'Awaiting payment'),
    held: t('Получено, удержано', 'Held'),
    queued: t('Начислено', 'Queued'),
    closed: t('Закрыто', 'Closed'),
    sent: t('Выплачено', 'Sent'),
    refunded: t('Возвращено', 'Refunded'),
    cancelled: t('Отменено', 'Cancelled'),
    review: t('Нужна сверка', 'Review'),
  };
  const rail = (r: OfflineRow) => (r.rail === 'bank_wire' ? t('Банк', 'Bank') : t('Касса', 'Cash'));
  const exportCsv = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([offlineCsv(rows!)], { type: 'text/csv;charset=utf-8' }));
    a.download = 'offline-all-usd.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  async function resolve(r: OfflineRow) {
    const reason = window.prompt(
      t(
        'Опишите решение по спору в 5–500 символах. После сохранения блокировка снимется. Возврат или начисление оформите отдельно.',
        'Enter resolution (5–500 characters). Unlock only. Refund or release separately.',
      ),
    );
    if (!reason?.trim()) return;
    setBusy(true);
    try {
      const response = await fetch('/api/ledger/resolve-review', {
        method: 'POST',
        headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify({ invoiceId: r.id, reason: reason.trim() }),
      });
      if (!response.ok || (await response.json()).reviewRequired !== false) throw Error();
      setNotice(
        t(
          'Решение сохранено. Деньги остаются на удержании до возврата или начисления.',
          'Resolution recorded. Funds remain held.',
        ),
      );
      await load();
      await onRefresh();
    } catch {
      setNotice(
        t('Проверьте статус спора и права администратора.', 'Check dispute status and administrator access.'),
      );
    } finally {
      setBusy(false);
    }
  }
  const [editing, edit] = useState<{
    id: string;
    version: number;
    action: 'hold' | 'resume' | 'partial' | 'recover';
  }>();
  async function adjust(event: React.FormEvent<HTMLFormElement>, row: OfflineRow) {
    event.preventDefault();
    if (!editing || busy || editing.version !== row.payoutVersion) return;
    const form = new FormData(event.currentTarget);
    const amount = (key: string) => Number(String(form.get(key)).replace(',', '.'));
    const action = editing.action;
    setBusy(true);
    try {
      const response = await fetch('/api/ledger/adjust-payout', {
        method: 'POST',
        headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceId: row.id,
          version: editing.version,
          action,
          reason: form.get('reason'),
          ...(action === 'recover'
            ? { supplierReference: form.get('supplierRef'), supplierAmountUsd: amount('supplierAmount') }
            : {}),
          ...(action === 'partial' || action === 'recover'
            ? {
                currency: 'USD',
                amountUsd: amount('refund'),
                feeReductionUsd: amount('reduction'),
                reference: form.get('reference'),
              }
            : {}),
        }),
      });
      if (!response.ok) throw Error();
      edit(undefined);
      setNotice(
        action === 'partial'
          ? t(
              'Возврат учтён. Выплата остаётся на удержании до решения.',
              'Credit recorded. Resolve the hold before paying.',
            )
          : t('Решение зарегистрировано', 'Decision recorded'),
      );
      await load();
      await onRefresh().catch(() => {});
    } catch {
      setNotice(
        t(
          'Проверьте документы, суммы и статус выплаты. Не повторяйте перевод.',
          'Check the documents, amounts and payout status. Do not transfer again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const expected = (r: OfflineRow) =>
    r.state === 'queued'
      ? r.net
      : rows!.filter((x) => x.session === r.session && x.state === 'waiting').reduce((a, x) => a + x.amount, 0);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!active || busy) return;
    const form = new FormData(event.currentTarget);
    const amount = String(form.get('amount')).trim().replace(',', '.');
    const reference = String(form.get('reference')).trim();
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || Math.round(Number(amount) * 100) !== expected(active)) {
      setNotice(t('Сумма не совпадает. Проверьте документ.', 'Amount mismatch. Check the document.'));
      return;
    }
    const outgoing = active.state === 'queued';
    const payload = {
      amountUsd: Number(amount),
      currency: 'USD',
      ...(outgoing
        ? { invoiceId: active.id, payeeId: active.payee, reference, version: active.payoutVersion }
        : {
            sessionId: active.session,
            [active.rail === 'bank_wire' ? 'bankReference' : 'cashReceipt']: reference,
          }),
    };
    setBusy(true);
    setNotice('');
    try {
      const res = await fetch('/api/ledger/' + (outgoing ? 'record-payout' : 'confirm-transfer'), {
        method: 'POST',
        headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw Error();
      const answer = await res.json();
      if (typeof answer.duplicate !== 'boolean') throw Error();
      setNotice(
        answer.duplicate
          ? t('Уже зарегистрировано', 'Already recorded')
          : t('Операция зарегистрирована', 'Recorded'),
      );
      setActive(undefined);
      await load();
      await onRefresh().catch(() =>
        setNotice(t('Запись сохранена. Обновите страницу.', 'Saved. Reload the page.')),
      );
    } catch {
      setNotice(
        t(
          'Не повторяйте перевод. Сверьте сумму с документом, проверьте свои права и найдите номер документа в реестре. Возможно, операция уже записана.',
          'Check the ledger, access, amount and reference. Do not send money again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  const queues = {
    all: t('Все счета', 'All invoices'),
    collect: t('Ждём оплату', 'Awaiting payment'),
    held: t('На удержании', 'Held'),
    pay: t('К выплате', 'Ready for payout'),
    review: t('Проверить', 'Needs review'),
    archive: t('Завершённые', 'Finished'),
  };
  const found = (rows ?? []).filter(r => matchesEntry(r, states[r.state], query));
  const visible = queue === 'all' ? found : found.filter(r => workQueue(r) === queue);
  return (
    <section className="rounded-card border bg-white p-4 space-y-3 text-sm text-ink">
      <div className="flex gap-2 flex-wrap items-center">
        <h2 className="text-lg font-semibold mr-auto">
          {t('Расчёты платформы через банк и кассу', 'Offline settlement')}
        </h2>
        <button
          className={button}
          type="button"
          disabled={busy}
          onClick={() => {
            setActive(undefined);
            setNotice('');
            void load();
          }}
        >
          {t('Обновить', 'Refresh')}
        </button>
        {rows && (
          <button className={button} type="button" onClick={exportCsv}>
            {t('Скачать CSV за всё время', 'All-time CSV')}
          </button>
        )}
      </div>
      <p>
        {t(
          'В отчёт входят только деньги, полученные платформой. Прямые платежи поставщикам здесь не учитываются. Месяц определяем по дате каждой операции в UTC. Остатки и реестр всегда показаны на текущий момент.',
          'Platform collections only. Direct supplier payments excluded. Month filters each event in UTC. Balances and ledger are current.',
        )}
      </p>
      {failure ? (
        <p role="alert">
          {t('Не удалось сверить операции. Пока итоги скрыты.', 'Reconciliation unavailable. Totals hidden.')}
        </p>
      ) : !rows ? (
        <p>{t('Загрузка…', 'Loading…')}</p>
      ) : (
        <>
          <label>
            {t('Месяц', 'Month')}{' '}
            <input className={input} type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
          <button className="p-2 underline" type="button" onClick={() => setMonth('')}>
            {t('Всё время', 'All time')}
          </button>
          {total.review > 0 && (
            <p role="alert" className="text-danger">
              {t('Итоги неполные. Операций вне расчёта до сверки', 'Incomplete. Excluded pending review')} ·{' '}
              {total.review}
            </p>
          )}
          <dl className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {Object.entries(labels).map(([key, label]) => (
              <div key={key} className="bg-mist p-2 rounded-ctl">
                <dt>{label}</dt>
                <dd className="font-semibold break-words">{usd(total[key])}</dd>
              </div>
            ))}
          </dl>
          <input
            className={input + ' w-full'}
            aria-label={t('Найти операцию', 'Find transaction')}
            placeholder={t(
              'Счёт, заказ, поставщик, статус или код платежа',
              'Invoice, order, supplier, state or payment code',
            )}
            disabled={busy || !!active || !!rows?.some(r => editing?.id === r.id && editing?.version === r.payoutVersion)}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            {Object.entries(queues).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={queue === key}
                disabled={busy || !!active || !!rows?.some(r => editing?.id === r.id && editing?.version === r.payoutVersion)}
                className={queue === key ? button : 'rounded-ctl border px-3 py-2'}
                onClick={() => setQueue(key)}>
                {label} · {key === 'all' ? found.length : found.filter(r => workQueue(r) === key).length}
              </button>
            ))}
          </div>
          <p className="text-muted">
            {t('Фильтры меняют только список счетов. В CSV попадут все счета. Подтверждайте операции по квитанции или выписке. Деньги через эту форму не переводятся.',
               'Filters affect the list only. CSV includes all invoices. Verify against a receipt or statement. This form does not transfer money.')}
          </p>
          {!visible.length && <p role="status">{t('По этим условиям счетов нет.', 'No matching invoices.')}</p>}
          {notice && (
            <p role="status" className="font-semibold">
              {notice}
            </p>
          )}
          {active && (
            <form key={active.id} onSubmit={submit} className="space-y-3 bg-brand-50 p-4 rounded-ctl break-all">
              <p>
                {active.state === 'queued'
                  ? t('Выплата поставщику', 'Supplier disbursement') + ' ' + active.payee
                  : rail(active) + ' · ' + t('Код платежа', 'Payment code') + ' ' + paymentCode(active.session)}{' '}
                · {usd(expected(active))}{active.state === 'waiting' && active.quotedThb ? ' = ' + formatThb(Math.round(active.quotedThb)) : ''} · {active.id}
              </p>
              {active.state === 'waiting' && active.quotedThb && <p>{t(
                'Гость платит в батах по курсу счёта. Сверьте поступление с суммой в батах. В поле ниже укажите сумму счёта в долларах.',
                'The guest pays in baht at the invoice rate. Check the baht amount, then enter the invoice total in dollars below.')}</p>}
              <div className="flex flex-wrap gap-3">
                <label>
                  {t('Сумма по документу, USD', 'Document amount, USD')}{' '}
                  <input className={input} name="amount" inputMode="decimal" required />
                </label>
                <label>
                  {t('№ перевода или кассового документа', 'Bank or cash receipt ID')}{' '}
                  <input
                    className={input}
                    name="reference"
                    minLength={4}
                    maxLength={128}
                    placeholder="AB-1234"
                    required
                  />
                </label>
              </div>
              <label className="block">
                <input type="checkbox" required />{' '}
                {t(
                  'Подтверждаю, что сверил получателя и движение денег по банковской выписке или кассовому документу. При сохранении деньги не переводятся.',
                  'I verified the recipient and funds against the bank or cash ledger. This does not move funds.',
                )}
              </label>
              <button className={button} disabled={busy}>
                {t('Зарегистрировать', 'Record')}
              </button>
              <button
                className="ml-4 underline"
                disabled={busy}
                type="button"
                onClick={() => setActive(undefined)}
              >
                {t('Отмена', 'Cancel')}
              </button>
            </form>
          )}
          <div className="max-h-80 overflow-auto divide-y">
            {visible.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-2 py-3 break-all">
                  <div className="mr-auto">
                    <strong>
                      {states[r.state]} · {rail(r)} · {usd(r.amount)}{r.state === 'waiting' && r.quotedThb ? ' · ' + t('ждём', 'expected') + ' ' + formatThb(Math.round(r.quotedThb)) : ''}
                    </strong>
                    <p>
                      {r.state === 'waiting' && <strong>{t('Код платежа', 'Payment code')} {paymentCode(r.session)} · </strong>}{r.id} · {r.order} · {r.session}
                    </p>
                    <small>
                      {t('Поставщик', 'Supplier')} {r.payee} · {usd(r.net)}
                    </small>
                  </div>
                  {r.state === 'disputed' && (
                    <div>
                      <p>{r.reviewReason}</p>
                      <button className={button} disabled={busy} type="button" onClick={() => resolve(r)}>
                        {t('Сохранить решение', 'Record resolution')}
                      </button>
                    </div>
                  )}
                  {r.recoveryAmount > 0 && (
                    <p>
                      {t('Возмещено поставщиком', 'Recovered from supplier')} · {usd(r.recoveryAmount)}
                    </p>
                  )}
                  {r.refundAmount !== undefined && (
                    <p>
                      {t('Возвращено клиенту', 'Customer refund')} · {usd(r.refundAmount)}
                    </p>
                  )}
                  {(r.state === 'queued' || (r.state === 'sent' && !r.refundAmount)) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {r.payoutBlocked && (
                        <strong>
                          {t('Выплата приостановлена', 'Payout on hold')} · {r.payoutReason}
                        </strong>
                      )}
                      {(['hold', 'partial', 'resume', 'recover'] as const)
                        .filter((action) =>
                          r.state === 'sent'
                            ? action === 'recover'
                            : action === 'recover' || r.slotBlocked
                              ? false
                              : action === 'hold'
                                ? !r.payoutBlocked
                                : r.payoutBlocked && (action === 'resume' || !r.refundAmount),
                        )
                        .map((action) => (
                          <button
                            key={action}
                            type="button"
                            className={button}
                            disabled={busy}
                            onClick={() => {
                              setActive(undefined);
                              edit({ id: r.id, version: r.payoutVersion, action });
                            }}
                          >
                            {action === 'recover'
                              ? t('Сверить возврат после выплаты', 'Reconcile refund after payout')
                              : action === 'hold'
                                ? t('Приостановить', 'Hold')
                                : action === 'partial'
                                  ? t('Учесть частичный возврат', 'Record partial refund')
                                  : t('Возобновить выплату', 'Resume payout')}
                          </button>
                        ))}
                      {editing?.id === r.id && editing.version === r.payoutVersion && (
                        <form
                          key={editing.action}
                          className="p-3 bg-mist grid gap-3 w-full break-normal"
                          onSubmit={(e) => adjust(e, r)}
                        >
                          <p>
                            {editing.action === 'recover'
                              ? t(
                                  'Подтвердите два документа одной даты UTC. Возмещение от поставщика и возврат клиенту. Фактическая выплата не изменяется.',
                                  'Verify both documents for the same UTC date. Supplier reimbursement and customer refund. Original payout preserved.',
                                )
                              : editing.action === 'hold'
                                ? t('Открыть спор и остановить выплату', 'Open dispute and stop payment')
                                : editing.action === 'resume'
                                  ? t(
                                      'Снять блокировку и вернуть выплату в очередь',
                                      'Resolve and return to queue',
                                    )
                                  : t(
                                      'Учесть одну документированную компенсацию. Введите согласованные суммы. Остаток возврата после уменьшения комиссии вычитается из выплаты поставщику. Выплата должна остаться положительной.',
                                      'Record one documented refund. Enter the agreed fee reduction. Remaining credit reduces the payout, which must stay positive.',
                                    )}
                          </p>
                          {editing.action === 'recover' && (
                            <>
                              <label>
                                {t('Получено от поставщика, USD', 'Recovered from supplier, USD')}{' '}
                                <input
                                  className={input}
                                  name="supplierAmount"
                                  type="number"
                                  required
                                  step="0.01"
                                  min="0.01"
                                  max={r.net / 100}
                                />
                              </label>
                              <label>
                                {t('Номер входящего документа', 'Supplier receipt ID')}{' '}
                                <input
                                  className={input}
                                  name="supplierRef"
                                  required
                                  minLength={4}
                                  maxLength={128}
                                />
                              </label>
                              <p>
                                {t(
                                  'Возмещение и уменьшение комиссии в сумме должны совпасть с возвратом.',
                                  'Recovery plus fee reduction must match refund.',
                                )}
                              </p>
                            </>
                          )}
                          {(editing.action === 'partial' || editing.action === 'recover') && (
                            <>
                              <p>
                                {t('Комиссия до возврата', 'Original commission')} · {usd(r.fee)}
                              </p>
                              <label>
                                {t('Возвращено, USD', 'Refunded, USD')}{' '}
                                <input
                                  className={input}
                                  required
                                  type="number"
                                  min="0.01"
                                  step="0.01"
                                  max={(r.amount - (editing.action === 'recover' ? 0 : 1)) / 100}
                                  name="refund"
                                />
                              </label>
                              <label>
                                {t('Уменьшение комиссии, USD', 'Fee reduction, USD')}{' '}
                                <input
                                  className={input}
                                  required
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  max={r.fee / 100}
                                  name="reduction"
                                />
                              </label>
                              <label>
                                {t('Номер документа возврата', 'Refund document ID')}{' '}
                                <input className={input} name="reference" minLength={4} maxLength={128} required />
                              </label>
                              <label>
                                <input type="checkbox" required />{' '}
                                {t(
                                  'Возврат уже выполнен и сверён. Денег эта операция не переводит.',
                                  'Refund settled and verified. No money will move.',
                                )}
                              </label>
                            </>
                          )}
                          <label>
                            {t('Основание решения', 'Reason')}{' '}
                            <textarea className={input} name="reason" required minLength={5} maxLength={500} />
                          </label>
                          <button className={button} disabled={busy}>
                            {t('Подтвердить решение', 'Confirm decision')}
                          </button>
                          <button type="button" disabled={busy} onClick={() => edit(undefined)}>
                            {t('Отмена', 'Cancel')}
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                  {!r.payoutBlocked && ['waiting', 'queued'].includes(r.state) && (
                    <button
                      type="button"
                      className={button}
                      disabled={busy}
                      onClick={() => {
                        edit(undefined);
                        setActive(r);
                        setNotice('');
                      }}
                    >
                      {r.state === 'queued'
                        ? t('Сверить выплату', 'Verify payout')
                        : t('Сверить поступление', 'Verify receipt')}
                    </button>
                  )}
                </div>
              ))}
          </div>
        </>
      )}
    </section>
  );
}
