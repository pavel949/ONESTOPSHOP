import React, { useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { destinationDay } from '../domain/destinationClock';
import { occupancyReport, occupancyTotal, type OccupancyRow } from '../domain/occupancy';
import type { BookingRecord, PropertyComplex } from '../types';

export function OccupancyReport({ properties, bookings, destination, ready }: { key?: string; properties: PropertyComplex[]; bookings: BookingRecord[]; destination: string; ready: boolean }) {
  const { t, locale } = useLanguage();
  const { formatPrice } = useCurrency();
  const [month, setMonth] = useState(() => destinationDay(destination).slice(0, 7));
  const rows = useMemo(() => occupancyReport(properties.filter((p) => p.destinationId === destination), bookings, month), [properties, bookings, destination, month]);
  if (!ready || !rows.length) return null;
  const total = occupancyTotal(rows);
  const pct = (v: number | null) => (v === null ? '—' : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(v));
  const usd = (v: number | null) => (v === null ? '—' : formatPrice(v));
  const cells = (r: OccupancyRow) => [
    [t('Загрузка', 'Occupancy'), pct(r.occupancy)],
    [t('Продано ночей', 'Nights sold'), `${r.sold} / ${r.available}`],
    [t('Средняя цена ночи', 'Average night'), usd(r.adrUsd)],
    [t('Доход на доступную ночь', 'Revenue per available night'), usd(r.revparUsd)],
    [t('Стоимость ночей', 'Night revenue'), usd(r.revenueUsd)],
  ];
  return <section className="min-w-0 space-y-3 rounded-card border border-line bg-white p-4" data-occupancy="">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h3 className="text-card font-semibold text-ink">{t('Загрузка и доходность', 'Occupancy and revenue')}</h3>
      <label className="text-xs text-muted">{t('Месяц проживания', 'Month of stay')}
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="mt-1 block min-h-11 rounded-ctl border border-line bg-field px-3 text-base text-ink" /></label>
    </div>
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-5">{cells(total).map(([k, v]) =>
      <div key={k} className="rounded-ctl bg-mist p-3"><dt className="text-xs text-muted">{k}</dt><dd className="text-lg font-semibold tabular-nums text-ink">{v}</dd></div>)}</dl>
    <table className="block w-full text-sm md:table">
      <thead className="hidden text-left text-xs text-muted md:table-header-group"><tr><th className="py-2 pr-3 font-medium">{t('Объект, категория, юнит', 'Property, category, unit')}</th>
        {cells(total).map(([k]) => <th key={k} className="px-2 py-2 text-right font-medium">{k}</th>)}</tr></thead>
      <tbody className="block divide-y divide-line-soft md:table-row-group">{rows.map((r) =>
        <tr key={r.key} data-level={r.level} className="block py-3 md:table-row">
          <th scope="row" className={`block py-2 pr-3 text-left md:table-cell ${r.level === 0 ? 'font-semibold text-ink' : 'font-normal text-body'}`}><span className="block" style={{ paddingInlineStart: r.level * 16 }}>{r.title}</span></th>
          {cells(r).map(([k, v]) => <td key={k} className="flex justify-between gap-3 px-2 py-1 tabular-nums md:table-cell md:py-2 md:text-right"><span className="text-muted md:hidden">{k}</span>{v}</td>)}
        </tr>)}</tbody>
    </table>
    <p className="text-xs text-muted">{t('Считаем подтверждённые брони по ночам проживания. Дни, закрытые в календаре, в доступные не входят. Помесячная аренда и брони с других площадок учтены в загрузке, но не в цене ночи.', 'Confirmed bookings are counted by night of stay. Days closed in the calendar are not available nights. Monthly leases and bookings from other sites count for occupancy, not for the night price.')}
      {total.unassigned > 0 && <> {t('Брони без указанного юнита', 'Bookings without a unit')}: {total.unassigned}.</>}</p>
  </section>;
}
