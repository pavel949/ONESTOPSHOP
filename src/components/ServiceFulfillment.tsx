import { askConfirm } from './ConfirmDialog';
import React, { useState } from 'react';
import type { Invoice, ServiceTicket } from '../types';
import { authHeaders, ledgerEnforced } from '../services/ledgerClient';

interface Props {
  ticket: ServiceTicket;
  invoice?: Invoice;
  onCancel?: (invoice: Invoice) => Promise<void>;
  currentUid?: string | null;
  isAdmin: boolean;
  t: (ru: string, en: string) => string;
  onCompleteTicket: (ticket: ServiceTicket) => Promise<void>;
  onRefresh?: () => Promise<void>;
}

export default function ServiceFulfillment({
  ticket,
  invoice,
  currentUid,
  isAdmin,
  t,
  onCompleteTicket,
  onRefresh,
  onCancel,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [held, setHeld] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reason, setReason] = useState('');
  const supplier = ticket.providerOwnerId === currentUid;
  const customer = ticket.userId === currentUid;
  const accepting = ticket.status === 'pending' || ticket.status === 'assigned';
  const delivered = ticket.status === 'completed';
  const enforced =
    ledgerEnforced() ||
    invoice?.paymentMethod === 'bank_wire' ||
    invoice?.paymentMethod === 'manager_invoice' ||
    Boolean(invoice?.paymentReference?.startsWith('chk_'));
  const button =
    'px-3.5 py-2 bg-brand hover:bg-brand-hover text-white rounded-ctl text-xs font-semibold disabled:opacity-50';
  if (invoice?.cancelledAt || ticket.status === 'cancelled' || invoice?.status === 'refunded')
    return <small>{t('Отменено', 'Cancelled')}</small>;
  if (invoice?.status === 'paid') return <small>{t('Начислено поставщику', 'Credited to supplier')}</small>;
  if (invoice?.reviewRequired || held)
    return (
      <small role="status">{t('На проверке. Выплата приостановлена.', 'Under review. Payout paused.')}</small>
    );
  if (invoice?.status !== 'escrow')
    return (
      <div className="grid gap-2 text-xs">
        <span>{t('Ожидается подтверждение оплаты', 'Awaiting payment confirmation')}</span>
        {customer && invoice?.status === 'unpaid' && invoice.paymentReference && (
          <span className="break-all">
            {invoice.paymentMethod === 'manager_invoice'
              ? t('Касса платформы', 'Platform cashier')
              : invoice.paymentMethod === 'bank_wire'
                ? t('Банковский перевод', 'Bank transfer')
                : t('Счёт', 'Invoice')}{' '}
            · {invoice.amount} USD · {invoice.paymentReference}
          </span>
        )}
        {enforced &&
          customer &&
          onCancel &&
          invoice?.status === 'unpaid' &&
          (invoice.paymentMethod === 'bank_wire' || invoice.paymentMethod === 'manager_invoice') && (
            <button
              type="button"
              disabled={busy}
              className={button}
              onClick={async () => {
                if (
                  !(await askConfirm(
                    t(
                      'Отменить все заказы этого платежа? Если деньги уже отправлены, обратитесь в поддержку.',
                      'Cancel all orders in this checkout? If you already sent money, contact support instead.',
                    ),
                  ))
                )
                  return;
                setBusy(true);
                setFailed(false);
                try {
                  await onCancel(invoice);
                } catch {
                  setFailed(true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('Отменить заказ', 'Cancel order')}
            </button>
          )}
        {failed && (
          <span role="alert">
            {t('Отмена не подтверждена. Обновите заказы.', 'Cancellation not confirmed. Refresh orders.')}
          </span>
        )}
      </div>
    );

  const act = async (review = false) => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (review) {
        const result = await fetch('/api/ledger/service-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
          body: JSON.stringify({ invoiceId: invoice.id, reason: reason.trim() }),
        });
        if (!result.ok || !(await result.json()).reviewRequired) throw new Error();
        setHeld(true);
        await onRefresh?.();
      } else if (enforced && supplier) {
        const response = await fetch('/api/ledger/fulfill', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
          body: JSON.stringify({
            ticketId: ticket.id,
            invoiceId: invoice.id,
            action: accepting ? 'accept' : 'complete',
          }),
        });
        if (!response.ok || (await response.json()).status !== (accepting ? 'in_progress' : 'completed'))
          throw new Error();
        await onRefresh?.();
      } else {
        await onCompleteTicket(ticket);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const canRelease = !supplier && (customer || isAdmin) && (enforced ? delivered : !delivered);
  const canDeliver =
    (enforced || !isAdmin) &&
    supplier &&
    !customer &&
    !delivered &&
    (accepting || ticket.status === 'in_progress');
  return (
    <div className="grid gap-2 text-xs" aria-live="polite">
      <span>
        {delivered
          ? t('Выполнено, ожидает выплаты', 'Delivered, payout pending')
          : accepting
            ? t('Ожидает принятия', 'Awaiting acceptance')
            : t('Принято в работу', 'In progress')}
      </span>
      {!reviewOpen && (canDeliver || canRelease) && (
        <button
          type="button"
          disabled={busy}
          className={button}
          onClick={async () => {
            if (
              !canRelease ||
              (await askConfirm(
                t(
                  'Подтвердить получение услуги и разрешить начисление поставщику?',
                  'Confirm service delivery and authorize credit to the supplier?',
                ),
              ))
            )
              void act();
          }}
        >
          {busy
            ? t('Сохранение…', 'Saving…')
            : canRelease
              ? t('Подтвердить и выплатить', 'Confirm and release payout')
              : enforced && accepting
                ? t('Принять заказ', 'Accept order')
                : t('Отметить выполненным', 'Mark delivered')}
        </button>
      )}
      {customer && enforced && canRelease && (
        <>
          <button
            type="button"
            disabled={busy}
            className="underline p-2"
            onClick={() => setReviewOpen(!reviewOpen)}
          >
            {reviewOpen ? t('Назад', 'Back') : t('Оспорить выполнение', 'Dispute delivery')}
          </button>
          {reviewOpen && (
            <>
              <label>
                {t(
                  'Причина для проверки (5–500 символов). Видна поставщику. Не указывайте личные данные.',
                  'Reason for review (5–500 characters). Visible to supplier. Omit personal data.',
                )}
                <textarea
                  maxLength={500}
                  className="w-full border p-2"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={busy || reason.trim().length < 5}
                className={button}
                onClick={() => void act(true)}
              >
                {t('Приостановить выплату и отправить на проверку', 'Pause payout and request review')}
              </button>
            </>
          )}
        </>
      )}
      {failed && (
        <span role="alert">
          {t('Не удалось подтвердить действие. Обновите заказы.', 'Action not confirmed. Refresh orders.')}
        </span>
      )}
    </div>
  );
}
