import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useLanguage } from '../../i18n';
import { formatThb } from '../../domain/seasonRules';
import { setTariffCell, tariffFor, validTariffCell, type TariffKey, type TariffRow } from '../../domain/tariffs';

export type TariffLevel = { id?: string; parentId?: string; label: string; count?: number };

const PRICES: TariffKey[] = ['nightly', 'weekend', 'low', 'high', 'peak'];
const TERMS: TariffKey[] = ['minNights', 'cleaning', 'deposit', 'includedGuests', 'extraGuest', 'weeklyPct', 'monthlyPct'];

/** One number of the table. Saves as it is typed; an impossible value stays visible and is never saved. */
export function TariffCell({ value, inherited, tariffKey, label, change, className = '' }: {
  value?: number; inherited?: number; tariffKey: TariffKey; label: string;
  change: (value: number | undefined) => void; className?: string;
}) {
  const { t } = useLanguage();
  const shown = value === undefined ? '' : String(value);
  const [draft, setDraft] = useState(shown);
  const [bad, setBad] = useState(false);
  useEffect(() => { setDraft(shown); setBad(false); }, [shown]);
  return <input
    type="text" inputMode="decimal" aria-label={label} aria-invalid={bad || undefined}
    title={bad ? t('Проверьте число. Пока оно не сохраняется.', 'Check the number. It is not saved yet.') : undefined}
    placeholder={inherited === undefined ? '—' : inherited.toLocaleString('ru-RU')}
    value={draft}
    onChange={(e) => {
      const text = e.target.value;
      setDraft(text);
      const clean = text.replace(/[\s\u00a0]/g, '').replace(',', '.');
      if (!clean) { setBad(false); change(undefined); return; }
      const next = /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : NaN;
      const ok = validTariffCell(tariffKey, next);
      setBad(!ok);
      if (ok) change(next);
    }}
    onBlur={() => { if (bad) { setDraft(shown); setBad(false); } }}
    className={`w-full min-h-11 rounded-ctl border bg-white px-2 text-right tabular-nums placeholder:text-subtle ${bad ? 'border-danger text-danger' : value === undefined ? 'border-line text-ink' : 'border-brand/50 text-ink font-semibold'} ${className}`}
  />;
}

/**
 * All prices and terms of the property on one screen: whole property → category → single unit.
 * An empty cell shows the inherited value in grey.
 */
export default function TariffTable({ levels, rows, change, nightly = true, addUnit, legacy, convertLegacy }: {
  levels: TariffLevel[]; rows: TariffRow[]; change: (rows: TariffRow[]) => void;
  /** Without nightly rent only the deposit applies. */
  nightly?: boolean;
  addUnit?: (categoryId: string) => void; legacy?: boolean; convertLegacy?: () => void;
}) {
  const { t } = useLanguage();
  const [tab, setTab] = useState<'prices' | 'terms'>('prices');
  const card = { bahtRates: rows };
  const names: Record<TariffKey, [string, string]> = {
    nightly: [t('Обычная ночь', 'Ordinary night'), t('если сезон не заполнен', 'when no season price is set')],
    weekend: [t('Выходные', 'Weekend'), t('пятница и суббота', 'Friday and Saturday')],
    low: [t('Низкий сезон', 'Low season'), t('май – октябрь', 'May – October')],
    high: [t('Высокий сезон', 'High season'), t('март, апрель, ноябрь', 'March, April, November')],
    peak: [t('Пик', 'Peak'), t('декабрь – февраль', 'December – February')],
    minNights: [t('Минимум ночей', 'Minimum nights'), t('от заезда', 'from arrival')],
    cleaning: [t('Уборка, ฿', 'Cleaning, ฿'), t('за всю поездку', 'per stay')],
    deposit: [t('Залог, ฿', 'Deposit, ฿'), t('возвращаем гостю', 'refundable')],
    includedGuests: [t('Гостей в цене', 'Guests included'), t('без доплаты', 'no surcharge')],
    extraGuest: [t('Ещё один гость, ฿', 'Extra guest, ฿'), t('за ночь', 'per night')],
    weeklyPct: [t('Скидка от 7 ночей, %', '7+ nights off, %'), '7–27'],
    monthlyPct: [t('Скидка от 28 ночей, %', '28+ nights off, %'), '28+'],
  };
  const keys: TariffKey[] = !nightly ? ['deposit'] : tab === 'prices' ? PRICES : TERMS;
  const tabs = [['prices', t('Цены за ночь, ฿', 'Nightly prices, ฿')], ['terms', t('Условия и сборы', 'Terms and fees')]] as const;
  const missing = !nightly ? [] : levels.filter((l) => l.id && !tariffFor(card, l.id).nightly);
  return <section aria-label={t('Таблица тарифов', 'Tariff table')} className="min-w-0 space-y-3 rounded-card border border-line bg-white p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="text-subhead font-semibold text-ink">{t('Тарифы', 'Tariffs')}</h3>
      {nightly && <div className="flex rounded-ctl bg-mist p-1">
        {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
          className="min-h-11 rounded-ctl px-3 font-medium text-muted aria-pressed:bg-white aria-pressed:text-brand">{label}</button>)}
      </div>}
    </div>
    <p className="text-muted">{t(
      'Верхняя строка действует на весь объект. Заполните ячейку у категории или номера, если там другая цена. Серые числа взяты с уровня выше.',
      'The top row applies to the whole property. Fill a cell for a category or room when it differs. Grey numbers come from the level above.')}</p>
    {legacy && <div className="flex flex-wrap items-center justify-between gap-2 rounded-ctl bg-ochre-50 p-3">
      <span className="min-w-0">{t('Старые цены этого объекта записаны в долларах.', 'This listing still keeps its older prices in dollars.')}</span>
      <button type="button" onClick={convertLegacy} className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white">{t('Перевести в баты', 'Convert to baht')}</button>
    </div>}
    <div className="-mx-4 overflow-x-auto px-4" tabIndex={0} role="region" aria-label={t('Цены по уровням', 'Prices by level')}>
      {/* On a phone every level becomes a card with named fields. */}
      <table className="w-full border-separate border-spacing-x-1 border-spacing-y-1 max-sm:block">
        <thead className="max-sm:hidden"><tr>
          <th scope="col" className="sticky left-0 z-10 min-w-32 bg-white pr-2 text-left font-semibold text-ink sm:min-w-40">{t('Уровень', 'Level')}</th>
          {keys.map((k) => <th key={k} scope="col" className="min-w-24 align-bottom text-right font-semibold text-ink">{names[k][0]}
            <span className="block text-xs font-normal text-muted">{names[k][1]}</span></th>)}
        </tr></thead>
        <tbody className="max-sm:block max-sm:space-y-3">{levels.map((level) => {
          const row = rows.find((r) => (r.unitId || undefined) === level.id);
          // What the cell would hold if it were empty: that is what the grey number promises.
          const without = (key: TariffKey) => tariffFor({ bahtRates: setTariffCell(rows, level.id, key, undefined) }, level.id)[key];
          return <tr key={level.id ?? 'all'} className="max-sm:grid max-sm:grid-cols-2 max-sm:items-end max-sm:gap-2 max-sm:rounded-card max-sm:border max-sm:border-line max-sm:p-3">
            <th scope="row" className="bg-white pr-2 text-left align-middle font-medium text-ink max-sm:col-span-2 sm:sticky sm:left-0 sm:z-10 sm:max-w-64">
              <span className={`block [overflow-wrap:anywhere] ${level.parentId ? 'border-l-2 border-line pl-3' : level.id ? '' : 'font-semibold'}`}>{level.label}
                {level.count !== undefined && <span className="block text-xs font-normal text-muted">{t('Мест в продаже', 'Units on sale')} · {level.count}</span>}
              </span>
              {level.id && !level.parentId && addUnit && <button type="button" onClick={() => addUnit(level.id!)}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brand"><Plus className="size-4" />{t('Номер со своей ценой', 'Room with its own price')}</button>}
            </th>
            {keys.map((k) => <td key={k} className="align-middle max-sm:block">
              <span aria-hidden="true" className="mb-1 block text-xs text-muted sm:hidden">{names[k][0]}, {names[k][1]}</span>
              <TariffCell tariffKey={k} label={`${names[k][0]} · ${level.label}`} value={row?.[k]} inherited={without(k)}
                change={(value) => change(setTariffCell(rows, level.id, k, value))} />
            </td>)}
          </tr>;
        })}</tbody>
      </table>
    </div>
    {missing.length > 0 && !legacy && <p role="status" className="text-danger">{t('Нет цены за ночь', 'No nightly price')} · {missing.map((l) => l.label).join(', ')}</p>}
    {nightly && tab === 'prices'
      ? <p className="text-xs text-muted">{t(
        'Пустой сезон считается по обычной ночи. Наценка выходных действует и в сезон. Особые даты и праздники задайте в календаре ниже.',
        'A season left empty uses the ordinary night. The weekend uplift also applies in season. Set holidays and special dates in the calendar below.')}
        {tariffFor(card).nightly ? ` ${t('Сейчас по объекту', 'Property now')} · ${formatThb(tariffFor(card).nightly!)}` : ''}</p>
      : <p className="text-xs text-muted">{t(
        'Залог не входит в сумму брони. Скидка считается от цены проживания.',
        'The deposit is not part of the booking total. Discounts apply to the accommodation price.')}</p>}
  </section>;
}
