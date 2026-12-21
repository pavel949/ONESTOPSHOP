import {filterSignal} from '../domain/filterSignal'
import {track} from '../utils/analytics'
import { useEffect, useRef } from 'react';

/**
 * Keeps a page's filters in the address bar (?beds=3&sort=price_asc) so a filtered view can be shared
 * and Back/Forward restores it. Values equal to their default are not written.
 *
 * - on mount and on popstate, `apply` receives a getter for the current query string;
 * - whenever a value changes, the query string is rewritten with replaceState (no extra history entry).
 *
 * App.tsx clears every key in PAGE_FILTER_KEYS when the user moves to another page.
 */
export function useUrlFilters(
  values: Record<string, string>,
  defaults: Record<string, string>,
  apply: (get: (key: string) => string | null, initial: boolean) => void
): void {
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const timer = useRef<number | undefined>(undefined);
  useEffect(()=>()=>window.clearTimeout(timer.current),[])
  const wroteOnce = useRef(false);

  useEffect(() => {
    const run = (initial: boolean) => {
      const p = new URLSearchParams(window.location.search);
      applyRef.current((k) => p.get(k), initial);
    };
    run(true);
    const onPop = () => {window.clearTimeout(timer.current);run(false)};
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const signature = JSON.stringify(values);
  useEffect(() => {
    if (!wroteOnce.current) {
      // The first pass would write the defaults before `apply` state lands; wait for the next change.
      wroteOnce.current = true;
      return;
    }
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(values)) {
      if (v !== '' && v !== defaults[k]) p.set(k, v);
      else p.delete(k);
    }
    const next = `${window.location.pathname}${p.toString() ? `?${p}` : ''}`;
    if (next !== `${window.location.pathname}${window.location.search}`) {
      const signal=filterSignal(new URLSearchParams(location.search),p,ALL_FILTER_KEYS)
      window.history.replaceState(window.history.state, '', next);
      if(signal){
        window.clearTimeout(timer.current)
        timer.current=window.setTimeout(()=>{
          if(location.pathname+location.search===next)track('filter_apply',signal)
        },450)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);
}

/** Search context set from the home search (query, date, guests): carried across pages, never cleared on navigation. */
const SEARCH_CONTEXT_KEYS = ['q', 'date', 'guests'];

/** Every filter key any page may put in the URL. */
const ALL_FILTER_KEYS = [
  'diningFilters','party','marina','boatRoute','crew','fuel','guideLanguage','withKids','freeCancel','rentalDays','gear','pickupClock','returnClock',
  'districts','branches','kinds','pathFilter','budget','savedOnly','serviceDay',
  // experiences
  'cat', 'cap', 'scope', 'dur', 'sort', 'q', 'date', 'transfer', 'inhouse',
  // rentals
  'stayAreas', 'stayTypes', 'type', 'beds', 'own', 'instant', 'pool', 'guests',
  // services
  'team', 'bill', 'area', 'carcap',
  // real estate
  'dev',
] as const;

export const oneOf = <V extends string>(v: string | null, allowed: readonly V[], fallback: V): V =>
  v && (allowed as readonly string[]).includes(v) ? (v as V) : fallback;

export const intIn = (v: string | null, min: number, max: number, fallback: number): number => {
  const n = Number(v);
  return v !== null && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

/** Page-specific filters: the keys that are cleared when the user moves to another page. */
export const PAGE_FILTER_KEYS = ALL_FILTER_KEYS.filter((k) => !SEARCH_CONTEXT_KEYS.includes(k));
