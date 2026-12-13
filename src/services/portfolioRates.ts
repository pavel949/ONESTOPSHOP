import {
  doc,
  runTransaction,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import type { PropertyComplex, CalendarDateOverride } from '../types';
import { destinationDay } from '../domain/destinationClock';
import { validRate, MAX_OVERRIDES } from '../domain/hostRates';
import { stayRange } from '../domain/realEstate';
import { addDaysToIso, diffDaysIso } from '../utils/pricingCalendar';

export type RateSelection = {
  id: string;
  units: string[];
  prior: CalendarDateOverride[];
};
export type PortfolioRate = {
  destination: string;
  start: string;
  checkout: string;
  amount: number;
  currency: 'USD' | 'THB';
  targets: RateSelection[];
};

// Firestore may return map keys in a different order. Preserve array order for price priority.
const signature = (rows: CalendarDateOverride[]) =>
  JSON.stringify(rows, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );

// Empty unit list = edit the listing-wide fallback. Existing unit prices and closures win.
// An unchanged Firestore snapshot is required to avoid silently overwriting another host's work.
export async function savePortfolioRate(db: Firestore, change: PortfolioRate) {
  const { destination, start, checkout, targets, amount, currency } = change;
  const days = diffDaysIso(start, checkout);
  if (
    !targets.length ||
    targets.length > 10 ||
    new Set(targets.map((t) => t.id)).size !== targets.length ||
    targets.some((t) => !/^[-\w]{1,128}$/.test(t.id)) ||
    !validRate(amount, currency) ||
    start < destinationDay(destination) ||
    days < 1 ||
    days > 366 ||
    stayRange(start, days, 'days')?.end !== checkout
  )
    throw Error('invalid');
  const batch = crypto.randomUUID();
  return runTransaction(db, async (tx) => {
    const snapshots = await Promise.all(
      targets.map((t) => tx.get(doc(db, 'properties', t.id))),
    );
    for (const [index, snapshot] of snapshots.entries()) {
      const property = snapshot.data() as PropertyComplex | undefined;
      const { units, prior } = targets[index];
      if (
        !property ||
        property.destinationId !== destination ||
        !property.dealModes.includes('rent_short') ||
        new Set(units).size !== units.length ||
        units.some(
          (id) =>
            !id ||
            !property.unitSummaries.some(
              (u) => u.unitId === id && u.pricePerNight > 0,
            ),
        )
      )
        throw Error('stale');
      const existing = property.rateCard?.dateOverrides ?? [];
      if (signature(existing) !== signature(prior)) throw Error('stale');
      const scopes = units.length ? units : [undefined];
      if (existing.length + scopes.length > MAX_OVERRIDES) throw Error('limit');
      const rows = scopes.map((unitId, i) => ({
        id: 'batch_' + batch + '_' + i,
        startDate: start,
        endDate: addDaysToIso(checkout, -1),
        ...(unitId ? { unitId } : {}),
        ...(currency === 'THB'
          ? { nightlyThb: amount }
          : { nightlyRate: amount }),
      }));
      tx.update(snapshot.ref, {
        'rateCard.dateOverrides': [...existing, ...rows],
        updatedAt: serverTimestamp(),
      });
    }
  });
}
