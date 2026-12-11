import type { SaleOffer, Tenure, UnitOffer } from '../types';

/**
 * Bulk creation of physical units: "20 floors x 8 apartments" or a pasted CSV.
 * Pure functions, no Firebase. The service writes the result in chunks.
 */

export const BULK_MAX_UNITS = 600;

export interface BulkTemplate {
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  viewType?: string;
  typeId?: string;
}

export interface BulkGridInput {
  buildingId?: string;
  /** Short label used in unit codes, e.g. "A". */
  buildingLabel: string;
  phaseId?: string;
  floorFrom: number;
  floorTo: number;
  perFloor: number;
  /** Template per position on the floor (1-based). Missing positions use `fallback`. */
  templates: Record<number, BulkTemplate>;
  fallback: BulkTemplate;
  /** Sale price of the cheapest floor, 0 = no sale offer. */
  basePrice: number;
  /** Price added per floor above floorFrom. */
  priceStepPerFloor: number;
  kind: SaleOffer['kind'];
  tenures: Tenure[];
}

export interface BulkUnitDraft {
  id: string;
  unitCode: string;
  floor: number;
  buildingId?: string;
  phaseId?: string;
  typeId?: string;
  name: string;
  bedrooms: number;
  bathrooms: number;
  areaSqm: number;
  viewType?: string;
  offers: UnitOffer[];
}

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

export function unitCodeFor(label: string, floor: number, position: number): string {
  return `${label}${floor}${String(position).padStart(2, '0')}`.slice(0, 32);
}

export function bulkUnitId(buildingKey: string, code: string): string {
  return cleanId(`u_${buildingKey}_${code}`);
}

export interface BulkResult {
  units: BulkUnitDraft[];
  errors: string[];
}

export function generateBulkUnits(input: BulkGridInput): BulkResult {
  const errors: string[] = [];
  const floors = input.floorTo - input.floorFrom + 1;
  if (!Number.isInteger(input.floorFrom) || !Number.isInteger(input.floorTo) || floors < 1) {
    errors.push('floors');
  }
  if (!Number.isInteger(input.perFloor) || input.perFloor < 1) errors.push('perFloor');
  if (errors.length) return { units: [], errors };
  if (floors * input.perFloor > BULK_MAX_UNITS) {
    return { units: [], errors: ['too_many'] };
  }
  const key = input.buildingId || input.buildingLabel || 'main';
  const units: BulkUnitDraft[] = [];
  for (let floor = input.floorFrom; floor <= input.floorTo; floor++) {
    for (let pos = 1; pos <= input.perFloor; pos++) {
      const tpl = input.templates[pos] ?? input.fallback;
      const code = unitCodeFor(input.buildingLabel, floor, pos);
      const price = Math.round(input.basePrice + input.priceStepPerFloor * (floor - input.floorFrom));
      units.push({
        id: bulkUnitId(key, code),
        unitCode: code,
        floor,
        ...(input.buildingId ? { buildingId: input.buildingId } : {}),
        ...(input.phaseId ? { phaseId: input.phaseId } : {}),
        ...(tpl.typeId ? { typeId: tpl.typeId } : {}),
        name: `${input.buildingLabel} ${code}`.trim(),
        bedrooms: tpl.bedrooms,
        bathrooms: tpl.bathrooms,
        areaSqm: tpl.areaSqm,
        ...(tpl.viewType ? { viewType: tpl.viewType } : {}),
        offers:
          input.basePrice > 0 && price > 0
            ? [{ mode: 'sale', kind: input.kind, price, tenures: input.tenures }]
            : [],
      });
    }
  }
  const seen = new Set<string>();
  for (const u of units) {
    if (seen.has(u.id)) errors.push(`duplicate:${u.unitCode}`);
    seen.add(u.id);
  }
  return { units: errors.length ? [] : units, errors };
}

const CSV_COLUMNS = ['code', 'floor', 'bedrooms', 'bathrooms', 'area', 'price', 'view'] as const;

/** Header: code,floor,bedrooms,bathrooms,area,price,view (view optional). Comma or semicolon or tab. */
export function parseUnitsCsv(
  text: string,
  ctx: { buildingId?: string; buildingLabel: string; phaseId?: string; kind: SaleOffer['kind']; tenures: Tenure[] }
): BulkResult {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const errors: string[] = [];
  if (lines.length === 0) return { units: [], errors: ['empty'] };
  const split = (l: string) => l.split(/[;,\t]/).map((c) => c.trim());
  let rows = lines;
  const first = split(lines[0]).map((c) => c.toLowerCase());
  if (first[0] === 'code') rows = lines.slice(1);
  if (rows.length > BULK_MAX_UNITS) return { units: [], errors: ['too_many'] };
  const key = ctx.buildingId || ctx.buildingLabel || 'main';
  const units: BulkUnitDraft[] = [];
  const seen = new Set<string>();
  rows.forEach((line, i) => {
    const c = split(line);
    const [code, floor, bed, bath, area, price, view] = c;
    const n = (v: string | undefined) => Number((v ?? '').replace(/\s/g, ''));
    const row = i + 1;
    if (!code || code.length > 32) return void errors.push(`row ${row}: code`);
    if (!Number.isFinite(n(floor)) || n(floor) < 0 || n(floor) > 200) return void errors.push(`row ${row}: floor`);
    if (!Number.isFinite(n(bed)) || n(bed) < 0) return void errors.push(`row ${row}: bedrooms`);
    if (!Number.isFinite(n(bath)) || n(bath) < 0) return void errors.push(`row ${row}: bathrooms`);
    if (!Number.isFinite(n(area)) || n(area) < 1) return void errors.push(`row ${row}: area`);
    const p = price ? n(price) : 0;
    if (!Number.isFinite(p) || p < 0) return void errors.push(`row ${row}: price`);
    const id = bulkUnitId(key, code);
    if (seen.has(id)) return void errors.push(`row ${row}: duplicate ${code}`);
    seen.add(id);
    units.push({
      id,
      unitCode: code,
      floor: Math.round(n(floor)),
      ...(ctx.buildingId ? { buildingId: ctx.buildingId } : {}),
      ...(ctx.phaseId ? { phaseId: ctx.phaseId } : {}),
      name: `${ctx.buildingLabel} ${code}`.trim(),
      bedrooms: n(bed),
      bathrooms: n(bath),
      areaSqm: n(area),
      ...(view ? { viewType: view.slice(0, 60) } : {}),
      offers: p > 0 ? [{ mode: 'sale', kind: ctx.kind, price: p, tenures: ctx.tenures }] : [],
    });
  });
  return { units: errors.length ? [] : units, errors };
}

export { CSV_COLUMNS };
