import { validThb } from './seasonRules';
import type { CalendarDateOverride } from '../types';
import { addDaysToIso, diffDaysIso } from '../utils/pricingCalendar';
import { stayRange } from './realEstate';

export const MAX_OVERRIDES = 365;
export const validRate = (value: number, currency: 'USD' | 'THB') =>
  currency === 'THB'
    ? validThb(value)
    : currency === 'USD' &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 1_000_000;

/** The editor collects a checkout day, while Firestore stores the last affected night. */
export function batchNightRates(
  current: CalendarDateOverride[],
  units: string[],
  start: string,
  checkout: string,
  price: number,
  batchId: string,
  currency: 'USD' | 'THB' = 'USD',
) {
  const days = diffDaysIso(start, checkout);
  if (
    !units.length ||
    units.some((id) => !id) ||
    new Set(units).size !== units.length ||
    !validRate(price, currency) ||
    days < 1 ||
    days > 180 ||
    stayRange(start, days, 'days')?.end !== checkout
  )
    return 'invalid';
  if (current.length + units.length > MAX_OVERRIDES) return 'limit';
  if (
    current.some(
      (row) =>
        (!row.unitId || units.includes(row.unitId)) &&
        row.startDate < checkout &&
        row.endDate >= start,
    )
  )
    return 'overlap';
  const next = units.map((unitId, i) => ({
    id: batchId + '_' + i,
    startDate: start,
    endDate: addDaysToIso(checkout, -1),
    unitId,
    ...(currency === 'THB' ? { nightlyThb: price } : { nightlyRate: price }),
  }));
  return current.concat(next);
}
