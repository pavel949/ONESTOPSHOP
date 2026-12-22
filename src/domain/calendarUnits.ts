import type { PropertyRateCard } from '../types';

export function resolveCalendarUnits(
  card: PropertyRateCard,
  units: { unitId: string }[],
): PropertyRateCard {
  const ids = new Set(units.map((u) => u.unitId));
  function resolve<T extends { unitId?: string }>(entry: T): T {
    if (!entry.unitId || ids.has(entry.unitId)) return entry;
    const index = /^unit_(\d+)$/.exec(entry.unitId);
    const unit = index && units[Number(index[1])];
    if (!unit) throw Error('Unknown calendar unit');
    return { ...entry, unitId: unit.unitId };
  }
  return {
    ...card,
    ...(card.bahtRates && {bahtRates:card.bahtRates.map(resolve)}),
    ...(card.dateOverrides && {
      dateOverrides: card.dateOverrides.map(resolve),
    }),
    ...(card.bookingWindows && {
      bookingWindows: card.bookingWindows.map(resolve),
    }),
    ...(card.bookingPolicies && {
      bookingPolicies: card.bookingPolicies.map(resolve),
    }),
  };
}
