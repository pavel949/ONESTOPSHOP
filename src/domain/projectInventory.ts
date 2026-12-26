import type { DealMode, PropertyUnitSummary, PhysicalUnit } from '../types';

export function hasPublicOffer(projectId: string, unit: PhysicalUnit) {
  return (
    unit.propertyId === projectId &&
    unit.status === 'available' &&
    Array.isArray(unit.offers) &&
    unit.offers.some((o) =>
      o.mode === 'sale'
        ? o.price > 0
        : [o.pricePerMonth, o.pricePerNight, o.pricePerYear].some(
            (rate) => Number.isFinite(rate) && Number(rate) > 0,
          ),
    )
  );
}

// A matching bedroom count and a matching price must belong to the same inventory record.
export function matchingInventory(
  units: PropertyUnitSummary[] | null | undefined,
  mode: DealMode | 'all' = 'all',
  beds: number | 'any' = 'any',
  budget = 0,
) {
  if (!Array.isArray(units) || units.length === 0) return [];
  const ids = new Set<string>();
  return units.filter((u) => {
    if (
      !u ||
      !u.unitId ||
      ids.has(u.unitId) ||
      !Number.isSafeInteger(u.availableCount) ||
      u.availableCount < 1
    )
      return false;
    if (beds !== 'any' && !(beds === 3 ? u.bedrooms >= 3 : u.bedrooms === beds))
      return false;
    if (budget > 0 && !(u.pricePerMonth > 0 && u.pricePerMonth <= budget))
      return false;
    const rates =
      mode === 'all'
        ? [u.pricePerNight, u.pricePerMonth, u.salePrice]
        : [
            mode === 'rent_short'
              ? u.pricePerNight
              : mode === 'rent_long'
                ? u.pricePerMonth
                : u.salePrice,
          ];
    if (!rates.some((rate) => Number.isFinite(rate) && rate > 0)) return false;
    ids.add(u.unitId);
    return true;
  });
}

export function inventoryCount(units: PropertyUnitSummary[] | null | undefined) {
  return matchingInventory(units).reduce(
    (sum, unit) => sum + unit.availableCount,
    0,
  );
}

// Read model only. Keep legacy standalone listings and hotel rate cards intact.
export function projectForMarket(project: import('../types').PropertyComplex) {
  if (
    project.listingScope === 'standalone' ||
    project.listingScope === 'hotel' ||
    project.listingScope === 'full_resort'
  )
    return project;
  const units = matchingInventory(project.unitSummaries ?? []);
  const minimum = (key: 'pricePerMonth' | 'pricePerNight' | 'salePrice') => {
    const prices = units
      .map((u) => u[key])
      .filter((p) => Number.isFinite(p) && p > 0);
    return prices.length ? Math.min(...prices) : 0;
  };
  return {
    ...project,
    minSalePrice: minimum('salePrice'),
    minPricePerNight: minimum('pricePerNight'),
    minPricePerMonth: minimum('pricePerMonth'),
    unitSummaries: units,
  };
}
