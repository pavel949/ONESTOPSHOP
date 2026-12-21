import { askConfirm } from './ConfirmDialog';
import { useState } from 'react';
import { useLanguage } from '../i18n';
import { slotCall } from '../services/slotsClient';
import type { IncidentRow } from './SlotIncidents';
type Match = { id: string; order: string; amount: number };
export function SlotInvoice({
  row,
  disabled,
  saved,
}: {
  row: IncidentRow;
  disabled: boolean;
  saved: () => void;
}) {
  const { t } = useLanguage();
  const [matches, show] = useState<Match[]>();
  const [error, say] = useState('');
  const [busy, lock] = useState(false);
  if (row.invoiceId)
    return (
      <div className="rounded-xl bg-white p-3 break-all">
        <strong>
          {t('Счёт', 'Invoice')} · {row.invoiceId}
        </strong>
        <p>
          {t('Заказ', 'Order')} · {row.ticketId}
        </p>
        {!['completed', 'resolved'].includes(row.status) && (
          <p className="break-normal">
            {t(
              'Выплата поставщику приостановлена. Отмена брони не оформляет возврат. Для возврата обратитесь в поддержку.',
              'Supplier payment on hold. Cancelling this slot does not refund the order. Contact support for a refund.',
            )}
          </p>
        )}
      </div>
    );
  if (
    row.orderId ||
    !['service', 'flowers'].includes(row.kind || '') ||
    !['confirmed', 'fulfilled', 'disputed'].includes(row.status)
  )
    return null;
  async function send(invoiceId?: string) {
    if (disabled || busy) return;
    if (
      invoiceId &&
      !(await askConfirm(
        t(
          'Связать бронь и счёт? Изменить привязку самостоятельно нельзя.',
          'Link this booking and invoice? You cannot change the link yourself.',
        ),
      ))
    )
      return;
    lock(true);
    say('');
    try {
      if (invoiceId) {
        await slotCall('link', { id: row.id, invoiceId });
        saved();
      } else {
        const result = await slotCall<{ matches: Match[] }>('invoices', {
          id: row.id,
        });
        show(result.matches);
      }
    } catch {
      show(undefined);
      say(
        t(
          'Не удалось проверить связь. Обновите брони и повторите попытку.',
          'Could not verify the link. Refresh bookings and retry.',
        ),
      );
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset className="min-w-0 my-2 space-y-2" disabled={busy || disabled}>
      <button
        type="button"
        onClick={() => send()}
        className="min-h-11 underline text-teal-900"
      >
        {t(
          'Найти оплаченный счёт для этой брони',
          'Find a paid invoice for this slot',
        )}
      </button>
      {matches && (
        <p>
          {matches.length
            ? t(
                'Проверьте номер заказа. После привязки выплата поставщику будет ждать подтверждения исполнения или решения по спору.',
                'Check your order ID. Linking holds supplier payment until confirmation or dispute resolution.',
              )
            : t(
                'Подходящих счетов нет. Проверьте дату, количество и подтверждение оплаты через специалиста или банк. Если есть спор, обратитесь в поддержку.',
                'No matching invoice. Check date, quantity and payment confirmation by manager or bank. Contact support for disputes.',
              )}
        </p>
      )}
      {matches?.map((m) => (
        <div key={m.id} className="p-2 border rounded-xl break-all">
          <p>
            {t('Заказ', 'Order')} · {m.order}
          </p>
          <p>
            {t('Счёт', 'Invoice')} · {m.id}
          </p>
          <button
            type="button"
            className="min-h-11 p-2 bg-teal-900 text-white rounded-xl"
            onClick={() => send(m.id)}
          >
            {t('Привязать счёт', 'Link invoice')} · {m.amount.toFixed(2)} USD
          </button>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
