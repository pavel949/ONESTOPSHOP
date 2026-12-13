import React, { useState, useEffect } from 'react';
import { useLanguage } from '../i18n';
import { slotCall } from '../services/slotsClient';

const reasons = {
  no_show: ['Гость не пришёл', 'Guest did not arrive'],
  delivery_failed: ['Не удалось доставить заказ', 'Delivery failed'],
  service_issue: ['Проблема с исполнением', 'Service issue'],
  customer_dispute: ['Обращение клиента', 'Customer dispute'],
  resolved: ['Вопрос решён', 'Issue resolved'],
  not_provided: ['Услуга не оказана', 'Service not provided'],
};
type Reason = keyof typeof reasons;
type Report = { reason: Reason; note: string };
export type IncidentRow = {
  id: string;
  status: string;
  kind?: string;
  decision?: string;
  customerReason?: Reason;
  supplierReason?: Reason;
};
type Case = Pick<IncidentRow, 'id'> & {
  title: string;
  date: string;
  hour: number;
  zone: string;
  enquiryId: string;
  orderId?: string;
  revision: number;
  supplier?: Report;
  customer?: Report;
};
export const incidentState = (status: string) =>
  ['resolved', 'not_provided', 'disputed'].includes(status);
function Action({
  id,
  choices,
  saved,
  destination,
  revision,
  disabled,
}: {
  id: string;
  choices: Reason[];
  saved: () => void;
  destination?: string;
  revision?: number;
  disabled?: boolean;
}) {
  const { t } = useLanguage();
  const [busy, lock] = useState(false),
    [error, say] = useState('');
  const admin = !!destination;
  return (
    <details className="mt-1 text-sm">
      <summary className="cursor-pointer py-3 text-teal-900 font-semibold">
        {admin
          ? t('Принять решение', 'Resolve case')
          : t('Сообщить о проблеме', 'Report a problem')}
      </summary>
      <form
        className="grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || disabled) return;
          const values = new FormData(e.currentTarget);
          const reason = values.get('reason'),
            note = String(values.get('note')).trim();
          if (note.length < 5) {
            say(
              t(
                'Введите не менее пяти символов.',
                'Enter at least five characters.',
              ),
            );
            return;
          }
          if (
            admin &&
            !confirm(
              t(
                'Закрыть обращение? Решение увидят обе стороны.',
                'Close case? Both parties will see the decision.',
              ),
            )
          )
            return;
          lock(true);
          say('');
          try {
            await slotCall(admin ? 'resolve' : 'report', {
              id,
              reason,
              note,
              destination,
              revision,
            });
            saved();
          } catch (e) {
            say(
              (e as { status?: number }).status === 409
                ? t(
                    'Статус или состав обращения изменился. Обновите список.',
                    'Case changed. Refresh the list.',
                  )
                : t(
                    'Не удалось сохранить. Обновите список и проверьте статус.',
                    'Could not save. Refresh and check status.',
                  ),
            );
          } finally {
            lock(false);
          }
        }}
      >
        <label>
          {admin ? t('Итог', 'Outcome') : t('Причина', 'Reason')}
          <select
            name="reason"
            className="border w-full p-2 rounded-lg bg-white"
            required
            defaultValue=""
          >
            <option value="">{t('Выберите вариант', 'Choose')}</option>
            {choices.map((k) => (
              <option key={k} value={k}>
                {t(...(reasons[k] as [string, string]))}
              </option>
            ))}
          </select>
        </label>
        <label>
          {admin
            ? t('Решение для клиента и поставщика', 'Decision for both parties')
            : t('Комментарий администратору', 'Comment for the administrator')}
          <textarea
            name="note"
            className="border rounded-lg p-2 w-full"
            required
            minLength={5}
            maxLength={500}
          />
        </label>
        <p>
          {t(
            'Не указывайте личные данные. Оплата и возврат оформляются отдельно.',
            'Do not share personal details. Payments and refunds are handled separately.',
          )}
        </p>
        <button
          type="submit"
          disabled={busy || disabled}
          className="p-3 rounded-xl text-white bg-teal-900"
        >
          {admin
            ? t('Закрыть обращение', 'Close case')
            : t('Передать на проверку', 'Submit for review')}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
export function SlotIssue({
  row,
  supplier = false,
  saved,
  disabled,
  started,
  ended,
}: {
  row: IncidentRow;
  supplier?: boolean;
  saved: () => void;
  disabled: boolean;
  started: boolean;
  ended: boolean;
}) {
  const { t } = useLanguage();
  if (row.status === 'resolved' || row.status === 'not_provided')
    return (
      <p>
        {t(...(reasons[row.status] as [string, string]))} · {row.decision}
      </p>
    );
  if (
    row.status !== 'disputed' &&
    (!started ||
      !(
        row.status === 'confirmed' ||
        (!supplier && row.status === 'fulfilled')
      ))
  )
    return null;
  const choices: Reason[] = supplier ? ['service_issue'] : ['customer_dispute'];
  if (supplier && row.kind === 'restaurant' && ended) choices.push('no_show');
  if (supplier && row.kind === 'flowers') choices.push('delivery_failed');
  return (
    <>
      {row.status === 'disputed' && (
        <p role="status" className="text-amber-900">
          {t(
            'Бронь на проверке. Решение появится здесь.',
            'Under review. The decision will appear here.',
          )}
        </p>
      )}
      {!(supplier ? row.supplierReason : row.customerReason) && (
        <Action
          id={row.id}
          choices={choices}
          saved={saved}
          disabled={disabled}
        />
      )}
    </>
  );
}
export function SlotIncidents({
  destination,
}: {
  destination: string;
  key?: string;
}) {
  const { t } = useLanguage();
  const [page, set] = useState<{ cases: Case[]; more: boolean }>(),
    [error, fail] = useState(false),
    [key, refresh] = useState(0);
  const update = () => refresh((x) => x + 1);
  useEffect(() => {
    let live = true;
    set(undefined);
    fail(false);
    slotCall<{ cases: Case[]; more: boolean }>('incidents', { destination })
      .then((p) => {
        if (live) set(p);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [destination, key]);
  return (
    <section className="space-y-2 p-3 rounded-xl border text-sm">
      <h3 className="font-semibold text-lg">
        {t('Спорные бронирования', 'Reservation issues')}
      </h3>
      <button className="underline py-2" type="button" onClick={update}>
        {t('Обновить обращения', 'Refresh cases')}
      </button>
      {error ? (
        <p role="alert">
          {t('Не удалось получить список', 'Could not load cases')}
        </p>
      ) : !page ? (
        <p>{t('Загрузка…', 'Loading…')}</p>
      ) : !page.cases.length ? (
        <p>{t('Нет открытых споров', 'No open cases')}</p>
      ) : (
        <>
          {page.more && (
            <p>
              {t(
                'Показаны первые 100 обращений. После закрытия появятся следующие.',
                'Showing first 100 cases. Close cases to see more.',
              )}
            </p>
          )}
          {page.cases.map((c) => (
            <article
              className="border rounded-xl p-3 [overflow-wrap:anywhere]"
              key={c.id}
            >
              <strong>
                {c.title} · {c.date} · {c.hour}:00 ({c.zone})
              </strong>
              <p>
                {t('Заявка', 'Enquiry')} · {c.enquiryId}
              </p>
              {c.orderId && (
                <p>
                  {t('Заказ', 'Order')} · {c.orderId}
                </p>
              )}
              {[c.supplier, c.customer].map(
                (r, i) =>
                  r && (
                    <p key={i}>
                      {t(...(reasons[r.reason] as [string, string]))} · {r.note}
                    </p>
                  ),
              )}
              <Action
                destination={destination}
                revision={c.revision}
                id={c.id}
                saved={update}
                choices={['resolved', 'not_provided']}
              />
            </article>
          ))}
        </>
      )}
    </section>
  );
}
