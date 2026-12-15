import { askConfirm } from './ConfirmDialog';
import {acceptsShift,toggleShift,type DiningShifts} from '../domain/diningShifts';
import {VisitBill,BouquetStock,type BillRow,type BouquetInventory} from './SlotCommerce';
import {BouquetChange,SlotIssue,incidentState,type IncidentRow} from './SlotIncidents';
import {DeliveryPointLink} from './DeliveryPointLink';
import type {DeliveryPoint} from '../domain/deliveryPoint';
import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n';
import { destinationDay, destinationZone } from '../domain/destinationClock';
import { slotCall } from '../services/slotsClient';

interface Resource extends DiningShifts {
  id: string;
  name: string;
  capacity: number;
  hours: number[];
}
interface Booking extends IncidentRow, BillRow {
  id: string;
  resourceId: string;
  hour: number;
  quantity: number;
  status: string;
  contact: string;
  address?: string;
  deliveryPoint?: DeliveryPoint;
  notes?: string;
}
interface Config {
  stock?: BouquetInventory;
  version: number;
  resources: Resource[];
}
interface Props {
  source: string;
  listingId: string;
  destinationId: string;
  vertical: string;
}
const clock = (h: number) => String(h).padStart(2, '0') + ':00';
const control = 'w-full min-w-0 p-2 rounded-lg border bg-white';
export function SlotManager({
  source,
  listingId,
  destinationId,
  vertical,
}: Props) {
  const { t } = useLanguage();
  const table = vertical === 'restaurants',
    flowers = vertical === 'flowers';
  const [date, setDate] = useState(destinationDay(destinationId));
  const [config, setConfig] = useState<Config>();
  const [draft, edit] = useState<Resource[]>([]);
  const [rows, setRows] = useState<Booking[]>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [notice, report] = useState('');
  const [refresh, reload] = useState(0);
  const [open, toggle] = useState(false);
  const base = { source, listingId };
  const today=destinationDay(destinationId);
  const currentHour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:destinationZone(destinationId),hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const dirty =
    JSON.stringify(draft) !== JSON.stringify(config?.resources ?? []);
  const label = table
    ? t('Столик', 'Table')
    : flowers
      ? t('Курьер', 'Courier')
      : t('Ресурс', 'Resource');
  useEffect(() => {
    if (!open || !date) return;
    let live = true;
    setRows(undefined);
    setError(false);
    const body = { source, listingId, date };
    Promise.all([
      slotCall<Config>('read', {...body,date: date < destinationDay(destinationId) ? destinationDay(destinationId) : date}),
      slotCall<{ reservations: Booking[] }>('list', body),
    ])
      .then(([cfg, list]) => {
        if (!live) return;
        setConfig(cfg);
        edit(cfg.resources);
        setRows([...list.reservations].sort((a, b) => a.hour - b.hour));
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [source, listingId, date, refresh, open]);
  async function submit(id?: string, fulfill = false) {
    if (busy || !config || !rows) return;
    if (
      id &&
      !(await askConfirm(
        fulfill ? t('Подтвердить, что услуга оказана? Клиенту останется подтвердить получение. Оплата не изменится.', 'Confirm delivery? The customer will need to acknowledge it. Payment remains unchanged.') : t(
          'Отменить бронь и освободить время?',
          'Cancel this booking and free the time?',
        ),
      ))
    )
      return;
    setBusy(true);
    report('');
    try {
      if (id) await slotCall(fulfill ? 'fulfill' : 'cancel', { id,revision:rows.find(r=>r.id===id)?.substitution?.revision });
      else
        await slotCall('configure', {
          ...base,
          version: config.version,
          resources: draft.map((r) => ({ ...r, name: r.name.trim() })),
        });
      report(
        id
          ? fulfill ? t('Ожидаем подтверждения клиента', 'Awaiting customer confirmation') : t('Бронь отменена', 'Booking cancelled')
          : t('Расписание сохранено', 'Schedule saved'),
      );
      reload((n) => n + 1);
    } catch (e) {
      report(
        (e as { status?: number }).status === 409
          ? t(
              'Конфликт изменений или действующая бронь. Обновите список.',
              'Conflict or active reservation. Refresh the list.',
            )
          : t(
              'Не удалось сохранить. Проверьте данные и связь.',
              'Could not save. Check inputs and connection.',
            ),
      );
    } finally {
      setBusy(false);
    }
  }
  const update = (i: number, patch: Partial<Resource>) => {
    report('');
    edit(draft.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };
  const valid =
    draft.every(
      (r) =>
        r.name.trim() && r.hours.length && r.capacity >= 1 && r.capacity <= 100,
    ) && new Set(draft.map((r) => r.id)).size === draft.length;
  return (
    <div className="mt-4 border-t pt-3 space-y-3 text-sm">
      <button
        type="button"
        aria-expanded={open}
        className="font-semibold text-teal-800 py-2"
        onClick={async () => {
          if (!dirty || (await askConfirm(t('Сбросить правки?', 'Discard edits?'))))
            toggle(!open);
        }}
      >
        {table
          ? t('Столики и брони', 'Tables and reservations')
          : flowers
            ? t('Интервалы доставки', 'Delivery windows')
            : t('Часовые слоты', 'Hourly slots')}{' '}
        {open ? '−' : '+'}
      </button>
      {open && (
        <>
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              {t('Брони на дату', 'Bookings on')} ·{' '}
              {destinationZone(destinationId)}
              <input
                type="date"
                className={control}
                value={date}
                disabled={dirty || busy}
                onChange={(e) => {
                  setDate(e.target.value);
                  report('');
                }}
              />
            </label>
            <button
              type="button"
              className="p-2 underline"
              disabled={busy}
              onClick={async () => {
                if (
                  !dirty ||
                  (await askConfirm(t('Сбросить правки?', 'Discard edits?')))
                ) {
                  report('');
                  reload((n) => n + 1);
                }
              }}
            >
              {t('Обновить', 'Refresh')}
            </button>
          </div>
          {notice && <p role="status">{notice}</p>}
          {error ? (
            <p role="alert">
              {t(
                'Расписание недоступно. Повторите загрузку.',
                'Schedule unavailable. Retry loading.',
              )}
            </p>
          ) : !date ? null : !rows ? (
            <p role="status">{t('Загрузка…', 'Loading…')}</p>
          ) : (
            <>
              {config?.stock && <BouquetStock stock={config.stock} base={base} disabled={busy||dirty} saved={()=>reload(x=>x+1)}/>}
              {!rows.length && (
                <p>
                  {t(
                    'На выбранную дату броней нет.',
                    'No reservations on this date.',
                  )}
                </p>
              )}
              {rows.map((b) => (
                <article
                  key={b.id}
                  className="p-3 bg-stone-50 rounded-lg break-words"
                >
                  <strong>
                    {clock(b.hour)}–{clock(b.hour + 1)} ·{' '}
                    {config?.resources.find((r) => r.id === b.resourceId)
                      ?.name ?? b.resourceId}{' '}
                    × {b.quantity}
                  </strong>
                  <p>{b.contact}</p>
                  <p>{b.address}</p>
                  <DeliveryPointLink point={b.deliveryPoint} />
                  <p>{b.notes}</p>
                  <BouquetChange row={b} supplier disabled={busy||dirty} saved={()=>reload(x=>x+1)} ended={date<today||(date===today&&b.hour<currentHour)}/>
                  {b.invoiceId && <p>{t("Связанный счёт","Linked invoice")} · {b.invoiceId}</p>}
                  <VisitBill row={b} disabled={busy||dirty} saved={()=>reload(x=>x+1)}/>
                  <SlotIssue row={b} supplier disabled={busy||dirty} saved={()=>reload(x=>x+1)} started={date<today||(date===today&&b.hour<=currentHour)} ended={date<today||(date===today&&b.hour<currentHour)}/>
                  {incidentState(b.status)?null:b.status === 'completed' ? t('Клиент подтвердил получение', 'Confirmed by customer') :
                   b.status === 'fulfilled' ? t('Ожидаем подтверждения клиента', 'Awaiting customer confirmation') :
                   b.status === 'confirmed' && (date < destinationDay(destinationId) ||
                     (date === destinationDay(destinationId) && b.hour <= Number(new Intl.DateTimeFormat('en-GB', {timeZone:destinationZone(destinationId),hour:'2-digit',hourCycle:'h23'}).format(new Date())))) ? (
                     <button type="button" disabled={busy || dirty || b.substitution?.state==='pending'} className="py-3 underline text-teal-900" onClick={()=>submit(b.id,true)}>
                       {flowers ? t('Букет доставлен','Flowers delivered') : table ? t('Гости обслужены','Guests served') : t('Услуга оказана','Service delivered')}
                     </button>
                   ) : b.status === 'confirmed' ? (
                    <button
                      type="button"
                      disabled={busy || dirty}
                      className="py-2 underline text-red-800"
                      onClick={() => submit(b.id)}
                    >
                      {t('Отменить бронь', 'Cancel booking')}
                    </button>
                  ) : (
                    <span>{t('Отменено', 'Cancelled')}</span>
                  )}
                </article>
              ))}
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (valid) void submit();
                }}
              >
                <h4 className="font-semibold">
                  {t('Ежедневное расписание', 'Daily schedule')}
                </h4>
                <p>
                  {t(
                    'Выберите начало каждого часа. Для общего ресурса укажите один код и одинаковую вместимость в разных предложениях.',
                    'Select start hours. Use the same code and capacity across offers sharing a resource.',
                  )}
                </p>
                {draft.map((r, i) => (
                  <fieldset
                    key={i}
                    disabled={busy}
                    className="border p-3 rounded-lg grid grid-cols-1 gap-2 min-w-0"
                  >
                    <legend>
                      {label} {i + 1}
                    </legend>
                    <label>
                      {t('Название', 'Name')}
                      <input
                        className={control}
                        value={r.name}
                        maxLength={80}
                        required
                        onChange={(e) => update(i, { name: e.target.value })}
                      />
                    </label>
                    <label>
                      {t('Код ресурса', 'Resource code')}
                      <input
                        className={control}
                        value={r.id}
                        required
                        pattern="[A-Za-z0-9_\-]+"
                        maxLength={128}
                        onChange={(e) => update(i, { id: e.target.value })}
                      />
                    </label>
                    <label>
                      {table
                        ? t('Мест за столиком', 'Seats per table')
                        : t('Вместимость в час', 'Hourly capacity')}
                      <input
                        className={control}
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={r.capacity || ''}
                        onChange={(e) =>
                          update(i, { capacity: Number(e.target.value) })
                        }
                      />
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                      {Array.from({ length: 24 }, (_, h) => {
                        const checked = r.hours.includes(h);
                        return (
                          <button
                            type="button"
                            key={h}
                            aria-pressed={checked}
                            className={
                              'rounded py-3 ' +
                              (checked
                                ? 'bg-teal-900 text-white'
                                : 'bg-stone-100')
                            }
                            onClick={() =>
                              update(i, {
                                hours: checked
                                  ? r.hours.filter((v) => v !== h)
                                  : [...r.hours, h].sort((a, b) => a - b),
                              })
                            }
                          >
                            {clock(h)}
                          </button>
                        );
                      })}
                    </div>
                    {table && date && date>=today && !!r.hours.length && <div>
                      <p className="font-semibold">{t('Исключения на дату','Date exceptions')} · {date}</p>
                      <p>{t('Закройте интервалы только для этого предложения. Бронирования сохраняются.','Close hours for this listing only. Existing reservations are protected.')}</p>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {r.hours.map(h=>{
                          const closed=!acceptsShift(r,date,h)
                          return <button key={h} type="button" className="min-h-11 px-3 border rounded-xl aria-pressed:bg-rose-50"
                            aria-pressed={closed} disabled={date===today&&h<=currentHour}
                            onClick={()=>update(i,{closedShifts:toggleShift(r,date,h)})}>
                            {clock(h)} · {closed?t('Закрыто','Closed'):t('Открыто','Open')}
                          </button>
                        })}
                      </div>
                    </div>}
                    <button
                      type="button"
                      className="text-red-800 p-2"
                      onClick={() => edit(draft.filter((_, j) => j !== i))}
                    >
                      {t('Убрать из расписания', 'Remove from schedule')}
                    </button>
                  </fieldset>
                ))}
                <button
                  type="button"
                  disabled={busy || draft.length >= 24}
                  className={control}
                  onClick={() =>
                    edit([
                      ...draft,
                      {
                        id: crypto.randomUUID(),
                        name: label + ' ' + (draft.length + 1),
                        capacity: 1,
                        hours: [],
                      },
                    ])
                  }
                >
                  {table
                    ? t('Добавить столик', 'Add table')
                    : flowers
                      ? t('Добавить курьера', 'Add courier')
                      : t('Добавить ресурс', 'Add resource')}
                </button>
                {dirty && !valid && (
                  <p>
                    {t(
                      'Проверьте названия, уникальность кодов, вместимость и выберите часы.',
                      'Check names, unique codes, capacity and start hours.',
                    )}
                  </p>
                )}
                {dirty && (
                  <button
                    disabled={!valid || busy}
                    className="w-full rounded-lg bg-teal-900 text-white p-3 disabled:opacity-50"
                  >
                    {t('Сохранить расписание', 'Save schedule')}
                  </button>
                )}
              </form>
            </>
          )}
        </>
      )}
    </div>
  );
}
