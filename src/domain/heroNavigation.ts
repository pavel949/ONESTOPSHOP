import type { HeroSearchPayload } from '../components/FirstScreenConcierge';
import type { SearchHit } from '../utils/federatedSearch';

/** A monthly-only hit can appear next to nightly offers. Its own rate takes precedence. */
export function hitCriteria(criteria: HeroSearchPayload, hit: Pick<SearchHit, 'group'|'priceUnit'>): HeroSearchPayload {
  return hit.group === 'rentals' && hit.priceUnit === 'month'
    ? { ...criteria, rentalMode: 'rent_long' }
    : criteria;
}

/** A project is a detail view of the current rental search. Never inherit it on another tab. */
export function searchForNewPage(
  previous: { pageKey?: string; search?: HeroSearchPayload } | null,
  pageKey: string,
  submitted?: HeroSearchPayload
) {
  if (submitted) return submitted;
  if (previous?.pageKey?.startsWith('stays|') && pageKey.startsWith('stays|') && previous.search?.marketMode === 'rent') {
    return previous.search;
  }
  return undefined;
}

export function nextDay(date: string, days = 1) {
  const start = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(start) ? new Date(start + days * 86400000).toISOString().slice(0,10) : '';
}
