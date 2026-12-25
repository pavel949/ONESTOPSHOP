import type { PropertyRateCard } from '../types';

export function resolveCalendarUnits(
  card: PropertyRateCard,
  units: { unitId: string }[],
): PropertyRateCard {
  const ids = new Set(units.map((u) => u.unitId));
  function saved(id: string): string {
    if (ids.has(id)) return id;
    const index = /^unit_(\d+)$/.exec(id);
    const unit = index && units[Number(index[1])];
    if (!unit) throw Error('Unknown calendar unit');
    return unit.unitId;
  }
  function resolve<T extends { unitId?: string; parentId?: string }>(entry: T): T {
    return {
      ...entry,
      ...(entry.unitId ? { unitId: saved(entry.unitId) } : {}),
      ...(entry.parentId ? { parentId: saved(entry.parentId) } : {}),
    };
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
