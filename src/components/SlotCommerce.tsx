import { useState } from 'react';
import { useLanguage } from '../i18n';
import { slotCall } from '../services/slotsClient';

export type BillRow = {
  id: string;
  billRole?: 'supplier' | 'customer' | 'admin';
  bill?: {
    revision: number;
    state: 'submitted' | 'accepted' | 'rejected' | 'verified';
    satang: number;
  };
};
type Part = { name: string; per: number; free: number };
export type BouquetInventory = {
  version: number;
  cutoff?: string;
  available: number | null;
  parts?: Part[];
};
type Control = { disabled: boolean; saved: () => void };
const input = 'w-full min-w-0 bg-white rounded-ctl border p-2 min-h-11';
const cta = 'p-3 rounded-card bg-brand text-white disabled:opacity-50';
function useRequest(saved: () => void) {
  const [busy, set] = useState(false);
  const [error, say] = useState('');
  const { t } = useLanguage();
  async function send(action: string, payload: object) {
    if (busy) return;
    set(true);
    say('');
    try {
      await slotCall(action, payload);
      saved();
    } catch {
      say(
        t(
          'Не удалось сохранить. Проверьте значения и обновите список перед повтором.',
          'Unable to save. Check the values and refresh the list before retrying.',
        ),
      );
    } finally {
      set(false);
    }
  }
  return { busy, error, send };
}
export function BouquetStock({
  stock,
  base,
  disabled,
  saved,
}: Control & {
  stock: BouquetInventory;
  base: { listingId: string; source: string };
}) {
  const { busy, error, send } = useRequest(saved);
  const { t } = useLanguage();
  const [cutoff,setCutoff]=useState(stock.cutoff??'');
  const [amount, set] = useState(String(stock.available ?? ''));
  const [parts, change] = useState<Part[]>(stock.parts ?? []);
  const update = (index: number, patch: Partial<Part>) =>
    change(parts.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  const [note, edit] = useState('');
  return (
    <details className="p-3 border rounded-card">
      <summary>
        {t('Свободные букеты для доставки', 'Available bouquets for delivery')}{' '}
        · {stock.available ?? t('Учёт выключен', 'Not tracked')}
      </summary>
      <fieldset className="space-y-2 min-w-0" disabled={busy || disabled}>
        <p>
          {t(
            'Укажите свободный остаток этого предложения за вычетом всех броней. Новые брони на любую дату уменьшат остаток. При отмене до доставки букет вернётся в продажу.',
            'Enter available stock for this offer excluding existing reservations. New bookings for any date reduce stock. Cancellation before delivery restores it.',
          )}
        </p>
        <label className="block">
          {t('Приём заказов на сегодня до (местное время, необязательно)','Same-day order cutoff (local time, optional)')}
          <input type="time" className={input} value={cutoff} onChange={e=>setCutoff(e.target.value)}/>
        </label>
        <label className="block">
          {t('В наличии, шт.', 'Available quantity')}
          <input
            className={input}
            inputMode="numeric"
            value={amount}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <label className="block">
          {t('Основание изменения', 'Reason for adjustment')}
          <input
            className={input}
            maxLength={160}
            value={note}
            onChange={(e) => edit(e.target.value)}
          />
        </label>
        <p>
          {t(
            'Состав букета. Укажите отдельный запас для этого предложения. Не учитывайте одни и те же цветы в разных карточках.',
            'Bouquet components. Allocate inventory to this offer only. Never count the same stock on multiple offers.',
          )}
        </p>
        {parts.map((p, i) => (
          <div
            key={i}
            className="rounded-card border p-2 grid gap-2 sm:grid-cols-2"
          >
            <label className="sm:col-span-2">
              {t('Название', 'Name')}
              <input
                className={input}
                value={p.name}
                maxLength={60}
                onChange={(e) => update(i, { name: e.target.value })}
              />
            </label>
            <label>
              {t('На букет, шт.', 'Per bouquet')}
              <input
                type="number"
                className={input}
                min={1}
                max={10000}
                value={Number.isFinite(p.per) ? p.per : ''}
                onChange={(e) => update(i, { per: e.target.valueAsNumber })}
              />
            </label>
            <label>
              {t('Свободно, шт.', 'Available units')}
              <input
                type="number"
                className={input}
                min={0}
                max={100000000}
                value={Number.isFinite(p.free) ? p.free : ''}
                onChange={(e) => update(i, { free: e.target.valueAsNumber })}
              />
            </label>
            <button
              type="button"
              className="min-h-11 underline"
              onClick={() => change(parts.filter((_, n) => n !== i))}
            >
              {t('Убрать компонент', 'Remove component')}
            </button>
          </div>
        ))}
        <button
          type="button"
          className="block min-h-11 underline"
          disabled={parts.length >= 16}
          onClick={() => change([...parts, { name: '', per: 1, free: 0 }])}
        >
          {t('Добавить компонент', 'Add component')}
        </button>
        {parts.length > 0 &&
          parts.every(
            (x) =>
              Number.isInteger(x.per) &&
              x.per > 0 &&
              Number.isInteger(x.free) &&
              x.free >= 0,
          ) && (
            <p>
              {t('Можно собрать из компонентов', 'Component capacity')} ·{' '}
              {Math.min(...parts.map((x) => Math.floor(x.free / x.per)))}
            </p>
          )}
        <button
          type="button"
          className={cta}
          disabled={
            !/^\d{1,7}$/.test(amount) ||
            +amount > 1000000 ||
            parts.some(
              (x) =>
                !x.name.trim() ||
                !Number.isInteger(x.per) ||
                x.per < 1 ||
                x.per > 10000 ||
                !Number.isInteger(x.free) ||
                x.free < 0 ||
                x.free > 100000000,
            ) ||
            new Set(parts.map((x) => x.name.trim().toLowerCase())).size !==
              parts.length ||
            note.trim().length < 3
          }
          onClick={() =>
            send('stock', {
              ...base,
              cutoff,
              version: stock.version,
              quantity: +amount,
              parts,
              note,
            })
          }
        >
          {t('Установить остаток', 'Set stock')}
        </button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </details>
  );
}
export function VisitBill({
  row,
  disabled,
  saved,
}: Control & { row: BillRow }) {
  const { t } = useLanguage();
  const { busy, error, send } = useRequest(saved);
  const [receipt, set] = useState('');
  const [amount, edit] = useState('');
  const { bill, billRole: role, id } = row;
  if (!role) return null;
  const state = bill?.state;
  const submit = role === 'supplier' && (!bill || state === 'rejected');
  const verify = role === 'admin' && state === 'accepted';
  const review = role === 'customer' && state === 'submitted';
  const label =
    state === 'submitted'
      ? t('Ожидаем ответа гостя', 'Awaiting guest')
      : state === 'rejected'
        ? t('Гость просит исправить сумму', 'Guest requested a correction')
        : state === 'verified'
          ? t('Чек сверен', 'Bill verified')
          : state === 'accepted'
            ? t('Гость подтвердил сумму', 'Guest confirmed the total')
            : t('Ожидаем чек', 'Awaiting bill');
  const command = (step: string) =>
    send('bill', {
      id,
      step,
      revision: bill?.revision ?? 0,
      ...(submit || verify
        ? {
            receipt,
            satang: Math.round(Number(amount.replace(',', '.')) * 100),
          }
        : {}),
    });
  return (
    <fieldset
      disabled={busy || disabled}
      className="min-w-0 p-3 my-2 bg-white rounded-card space-y-2"
    >
      <legend>{t('Счёт ресторана', 'Restaurant bill')}</legend>
      <p>
        {label}
        {bill && !verify ? ' · ' + (bill.satang / 100).toFixed(2) + ' THB' : ''}
      </p>
      {(submit || verify) && (
        <>
          <p>
            {t(
              'Сверьте номер и итог по кассовому чеку. Деньги не списываются.',
              'Check the receipt number and total against the original. No charge will be made.',
            )}
          </p>
          <label className="block">
            {t('Номер чека', 'Receipt number')}
            <input
              className={input}
              value={receipt}
              maxLength={64}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <label className="block">
            {t('Итого, THB', 'Total, THB')}
            <input
              className={input}
              value={amount}
              inputMode="decimal"
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={cta}
            disabled={
              !/^[a-zA-Z0-9][a-zA-Z0-9._/-]{2,63}$/.test(receipt) ||
              !/^\d{1,8}([.,]\d{1,2})?$/.test(amount) ||
              Number(amount.replace(',', '.')) <= 0
            }
            onClick={() => command(submit ? 'submit' : 'verify')}
          >
            {verify
              ? t('Сверить с оригиналом', 'Verify original')
              : t(
                  'Запросить подтверждение гостя',
                  'Request guest confirmation',
                )}
          </button>
        </>
      )}
      {review && (
        <>
          <p>
            {t(
              'Проверьте сумму по чеку. Подтверждение не списывает деньги.',
              'Check your bill. Confirmation does not charge you.',
            )}
          </p>
          <button
            type="button"
            className={cta}
            onClick={() => command('accept')}
          >
            {t('Сумма верна', 'Correct amount')}
          </button>
          <button
            type="button"
            className="p-3 underline"
            onClick={() => command('reject')}
          >
            {t('Сообщить об ошибке', 'Report an error')}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
