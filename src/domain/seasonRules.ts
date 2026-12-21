import type { CalendarDateOverride as Rule } from '../types';

// Single source of truth for runtime THB/USD conversion.
// Updated dynamically from server /api/public-config and admin platformRegistries/currencies.
// Thai prices are stored in baht, calculated in satang, and converted with the live rate.
export const DEFAULT_THB_PER_USD = 32;
export const isValidThbPerUsd = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 10 && n <= 100;

let activeThbPerUsd = DEFAULT_THB_PER_USD;
const fxListeners = new Set<(rate: number) => void>();

export function getThbPerUsd(): number {
  return activeThbPerUsd;
}

export function setRuntimeThbPerUsd(rate: unknown): number {
  if (!isValidThbPerUsd(rate)) return activeThbPerUsd;
  if (activeThbPerUsd !== rate) {
    activeThbPerUsd = rate;
    for (const listener of fxListeners) {
      try {
        listener(activeThbPerUsd);
      } catch {
        // ignore subscriber errors
      }
    }
  }
  return activeThbPerUsd;
}

export function subscribeThbPerUsd(listener: (rate: number) => void): () => void {
  fxListeners.add(listener);
  return () => {
    fxListeners.delete(listener);
  };
}

export const satang = (value: number) => Math.round(value * 100);
export const validThb = (n: unknown): n is number =>
  typeof n === 'number' &&
  Number.isFinite(n) &&
  n >= 1 &&
  n <= 8000000 &&
  satang(n) / 100 === n;
export function applies(rule: Rule, iso: string) {
  if (!rule.startDate || !rule.endDate || iso < rule.startDate) return false;
  if (!rule.annual || rule.blocked) return iso <= rule.endDate;
  if (rule.exclusions?.some((r) => r.start <= iso && iso <= r.end))
    return false;
  const start = rule.startDate.slice(5),
    end = rule.endDate.slice(5),
    day = iso.slice(5);
  return start <= end ? day >= start && day <= end : day >= start || day <= end;
}

export function copyRates(
  rules: Rule[],
  unitId: string | undefined,
  batch: string,
): Rule[] {
  return rules
    .filter(
      (r) =>
        !r.blocked &&
        !r.id.startsWith('ical_') &&
        (validThb(r.nightlyThb) ||
          Number(r.nightlyRate) > 0 ||
          Number.isFinite(r.adjustmentPct)),
    )
    .map((rule, i) => {
      const { unitId: old, exclusions, ...rest } = rule;
      return { ...rest, id: batch + '_' + i, ...(unitId ? { unitId } : {}) };
    });
}

export const formatThb=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2})+' ฿';
