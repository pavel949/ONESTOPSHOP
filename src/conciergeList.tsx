import React, { useSyncExternalStore } from 'react';
import { Check, Plus } from 'lucide-react';
import { useLanguage } from './i18n';

/**
 * Things a guest wants the team to arrange together. These offers have no live calendar, so they cannot
 * go through checkout: the whole list leaves as one ordinary enquiry.
 */
export type ConciergeItem = { id: string; ru: string; en: string; priceThb?: number };

const KEY = 'myuno.concierge.v1';
export const MAX_CONCIERGE_ITEMS = 12;

export function readConciergeItems(raw: string | null): ConciergeItem[] {
  try {
    const rows: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r): r is ConciergeItem => !!r && [r.id, r.ru, r.en].every((v) => typeof v === 'string' && v.length > 0 && v.length < 200))
      .map(({ id, ru, en, priceThb }) => ({ id, ru, en, ...(typeof priceThb === 'number' && priceThb > 0 ? { priceThb } : {}) }))
      .slice(0, MAX_CONCIERGE_ITEMS);
  } catch {
    return [];
  }
}

const load = () => {
  try { return readConciergeItems(sessionStorage.getItem(KEY)); } catch { return []; }
};
let items: ConciergeItem[] = typeof window === 'undefined' ? [] : load();
const listeners = new Set<() => void>();

function save(next: ConciergeItem[]) {
  items = next;
  try { sessionStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: the list lives until reload */ }
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export const toggleConciergeItem = (item: ConciergeItem) =>
  save(items.some((x) => x.id === item.id) ? items.filter((x) => x.id !== item.id) : [...items, item].slice(0, MAX_CONCIERGE_ITEMS));
export const clearConciergeItems = () => save([]);
export const useConciergeItems = () => useSyncExternalStore(subscribe, () => items, () => items);

export function AddToRequest({ item }: { item: ConciergeItem }) {
  const { t } = useLanguage();
  const rows = useConciergeItems();
  const added = rows.some((x) => x.id === item.id);
  const full = !added && rows.length >= MAX_CONCIERGE_ITEMS;
  const Icon = added ? Check : Plus;
  return (
    <button
      type="button"
      data-add-to-request=""
      aria-pressed={added}
      disabled={full}
      aria-label={(added ? t('Убрать из заявки', 'Remove from request') : t('Добавить в заявку', 'Add to request')) + ' · ' + t(item.ru, item.en)}
      onClick={(e: React.MouseEvent) => { e.stopPropagation(); toggleConciergeItem(item); }}
      className="absolute bottom-2.5 left-2.5 z-10 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line/60 bg-field px-3.5 text-xs font-semibold text-ink transition-colors cursor-pointer hover:border-ocean hover:text-ocean aria-pressed:border-ocean aria-pressed:bg-ocean-50 aria-pressed:text-ocean-ink disabled:opacity-60"
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{added ? t('В заявке', 'Added') : t('В заявку', 'Add')}</span>
    </button>
  );
}
