import type { PhysicalUnit, PropertyComplex, PropertyUnitSummary } from '../types';
import { canonicalUnitCode } from './unitRegistry';

/**
 * How many homes can still be bought. A layout carries a number typed by hand; the register lists real homes
 * with their status. Once the register has any home of a layout, the register decides, so one home is never
 * counted twice and a sold one is never offered.
 */
type Layout = Pick<PropertyUnitSummary, 'unitId' | 'unitCode' | 'bedrooms' | 'areaSqm' | 'salePrice' | 'availableCount'>;
const sale = (u: PhysicalUnit) => u.offers?.some((o) => o.mode === 'sale' && Number.isFinite(o.price) && o.price > 0);
const positive = (n: number) => (Number.isSafeInteger(n) && n > 0 ? n : 0);

/** The studio keeps one register row per resale layout; it stands for the layout itself, not for one more home. */
export const mirrorsLayout = (u: Pick<PhysicalUnit, 'id' | 'typeId'>) => !!u.typeId && u.id === u.typeId + '_unit';

export function layoutOf<T extends Layout>(u: PhysicalUnit, layouts: T[]): T | undefined {
  const direct = layouts.find((l) => l.unitId === u.typeId || l.unitId === u.id);
  if (direct || u.typeId) return direct;
  const code = canonicalUnitCode(u.unitCode || '');
  const single = code ? layouts.filter((l) => l.availableCount <= 1 && l.unitCode && canonicalUnitCode(l.unitCode) === code) : [];
  if (single.length === 1) return single[0];
  // Imported price lists do not name the layout. Same bedrooms and area is enough when only one layout fits.
  if (!u.offers?.some((o) => o.mode === 'sale' && o.kind === 'new') || !u.areaSqm) return undefined;
  const alike = layouts.filter((l) => l.salePrice > 0 && l.bedrooms === u.bedrooms && Math.abs(l.areaSqm - u.areaSqm!) <= 0.5);
  return alike.length === 1 ? alike[0] : undefined;
}

/** Homes left in one layout, or undefined while the register knows nothing about it. */
export function registeredCount(layout: Layout, own: PhysicalUnit[]): number | undefined {
  const homes = own.filter((u) => !mirrorsLayout(u));
  if (homes.length) return homes.filter((u) => u.status === 'available' && sale(u)).length;
  const mirror = own[0];
  if (!mirror) return undefined;
  const typed = positive(layout.availableCount);
  return mirror.status === 'available' ? Math.max(1, typed) : typed > 1 ? typed : 0;
}

export function homesForSale(
  project: Pick<PropertyComplex, 'id' | 'unitSummaries'>,
  register: PhysicalUnit[] = [],
  /** Register ids with an approved owner's advert, for homes the register itself has no sale price for. */
  advertised: string[] = []
): { total: number; byLayout: Map<string, number> } {
  const layouts = project.unitSummaries ?? [];
  const units = register.filter((u) => u.propertyId === project.id);
  const own = new Map<string, PhysicalUnit[]>();
  const loose: PhysicalUnit[] = [];
  for (const u of units) {
    const layout = layoutOf(u, layouts);
    if (layout) own.set(layout.unitId, [...(own.get(layout.unitId) ?? []), u]);
    else loose.push(u);
  }
  const byLayout = new Map<string, number>();
  for (const l of layouts)
    if (l.salePrice > 0 && !byLayout.has(l.unitId))
      byLayout.set(l.unitId, registeredCount(l, own.get(l.unitId) ?? []) ?? positive(l.availableCount));
  const extra = new Set(
    units.filter((u) => u.status === 'available' && (sale(u) ? loose.includes(u) : advertised.includes(u.id))).map((u) => u.id)
  );
  return { total: [...byLayout.values()].reduce((n, c) => n + c, 0) + extra.size, byLayout };
}
