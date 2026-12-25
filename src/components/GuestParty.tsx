import React from 'react';
import { useLanguage } from '../i18n';

export type Party = { children: number; infants: number; pets: number };
export const emptyParty: Party = { children: 0, infants: 0, pets: 0 };

/** Line for the booking notes, so the host sees who is coming. */
export function partyNote(party: Party, guests: number, t: (ru: string, en: string) => string) {
  const children = Math.min(party.children, Math.max(0, guests - 1));
  if (!children && !party.infants && !party.pets) return '';
  return [
    `${t('Взрослых', 'Adults')} ${guests - children}`,
    children && `${t('детей', 'children')} ${children}`,
    party.infants && `${t('младенцев', 'infants')} ${party.infants}`,
    party.pets && `${t('питомцев', 'pets')} ${party.pets}`,
  ].filter(Boolean).join(', ');
}

export default function GuestParty({ value, guests, change }: { value: Party; guests: number; change: (party: Party) => void }) {
  const { t } = useLanguage();
  const rows = [
    ['children', t('Из них дети', 'Children included'), t('2–12 лет, входят в число гостей', 'Ages 2–12, counted as guests'), Math.max(0, guests - 1)],
    ['infants', t('Младенцы', 'Infants'), t('До 2 лет, сверх числа гостей', 'Under 2, not counted'), 5],
    ['pets', t('Питомцы', 'Pets'), t('Уточним у хоста, можно ли', 'We confirm with the host'), 5],
  ] as const;
  const total = Math.min(value.children, rows[0][3]) + value.infants + value.pets;
  return <details className="rounded-ctl border border-line bg-white px-3 text-sm">
    <summary className="flex min-h-11 cursor-pointer items-center justify-between font-medium text-ink">
      <span>{t('Дети, младенцы, питомцы', 'Children, infants, pets')}</span><span className="tabular-nums text-muted">{total || t('Нет', 'None')}</span></summary>
    <div className="divide-y divide-line-soft pb-2">{rows.map(([key, label, hint, max]) => {
      const now = Math.min(value[key], max);
      const step = 'size-11 rounded-full border border-line text-ink disabled:opacity-40';
      return <div key={key} className="flex items-center justify-between gap-3 py-2">
        <span className="min-w-0"><span className="block text-ink">{label}</span><span className="block text-xs text-muted">{hint}</span></span>
        <span className="flex shrink-0 items-center gap-2">
          <button type="button" className={step} disabled={now <= 0} aria-label={`${label}: ${t('меньше', 'fewer')}`} onClick={() => change({ ...value, [key]: now - 1 })}>−</button>
          <span className="w-5 text-center tabular-nums" aria-live="polite">{now}</span>
          <button type="button" className={step} disabled={now >= max} aria-label={`${label}: ${t('больше', 'more')}`} onClick={() => change({ ...value, [key]: now + 1 })}>+</button>
        </span></div>;
    })}</div>
  </details>;
}
