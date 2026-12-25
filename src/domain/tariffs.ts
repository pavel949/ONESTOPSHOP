import type { PropertyRateCard } from '../types';
import { validThb } from './seasonRules';

/**
 * One row of the tariff table, in baht. A row without `unitId` is the whole property; a row with
 * `parentId` is a single apartment or room that belongs to that category.
 * An empty cell always means "same as one level up".
 */
export type TariffRow = NonNullable<PropertyRateCard['bahtRates']>[number];
export type SeasonColumn = 'low' | 'high' | 'peak';
export const PRICE_KEYS = ['nightly', 'weekend', 'low', 'high', 'peak'] as const;
export const FEE_KEYS = ['cleaning', 'deposit', 'extraGuest'] as const;
export const PCT_KEYS = ['weeklyPct', 'monthlyPct'] as const;
export const COUNT_KEYS = ['minNights', 'includedGuests'] as const;
export type TariffKey =
  | (typeof PRICE_KEYS)[number]
  | (typeof FEE_KEYS)[number]
  | (typeof PCT_KEYS)[number]
  | (typeof COUNT_KEYS)[number];
export const TARIFF_KEYS: readonly TariffKey[] = [...PRICE_KEYS, ...FEE_KEYS, ...PCT_KEYS, ...COUNT_KEYS];

const scaled = ['weekend', 'low', 'high', 'peak'] as const;
const has = (list: readonly string[], key: string) => list.includes(key);

/** Is this a value the table may store in the given column? Zero is a real fee: "free cleaning". */
export function validTariffCell(key: TariffKey, value: unknown): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (has(PRICE_KEYS, key)) return validThb(value);
  if (has(FEE_KEYS, key)) return value === 0 || validThb(value);
  if (has(PCT_KEYS, key)) return value >= 0 && value <= 95;
  return Number.isInteger(value) && value >= 1 && value <= (key === 'minNights' ? 180 : 100);
}

const rowsOf = (card?: PropertyRateCard): TariffRow[] =>
  Array.isArray(card?.bahtRates) ? card.bahtRates.filter(Boolean) : [];

/** Calendar scopes of a unit, the most specific first: the unit itself, then its category. */
export function unitScope(card: PropertyRateCard | undefined, unitId?: string): string[] {
  if (!unitId) return [];
  const parent = rowsOf(card).find((r) => r.unitId === unitId)?.parentId;
  return parent && parent !== unitId ? [unitId, parent] : [unitId];
}

/** Property → category → unit. A level that names its own nightly price rescales the seasons it leaves empty. */
export function tariffFor(card: PropertyRateCard | undefined, unitId?: string): Partial<Record<TariffKey, number>> {
  const rows = rowsOf(card);
  const chain = [undefined, ...unitScope(card, unitId).reverse()];
  let out: Partial<Record<TariffKey, number>> = {};
  for (const id of chain) {
    const row = rows.find((r) => (r.unitId || undefined) === id);
    if (!row) continue;
    const next = { ...out };
    if (validTariffCell('nightly', row.nightly)) {
      for (const key of scaled) {
        const above = out[key];
        if (above !== undefined && out.nightly) next[key] = Math.max(1, Math.round((above * row.nightly) / out.nightly));
      }
    }
    for (const key of TARIFF_KEYS) {
      const value = row[key];
      if (validTariffCell(key, value)) next[key] = value;
    }
    out = next;
  }
  return out;
}

/** Price of one night. The weekend price is an uplift on the ordinary price, so it also applies in season. */
export function nightThb(card: PropertyRateCard | undefined, unitId: string | undefined, season: SeasonColumn, weekend: boolean) {
  const tariff = tariffFor(card, unitId);
  if (!tariff.nightly) return;
  const seasonal = tariff[season];
  const uplift = weekend && tariff.weekend ? tariff.weekend : undefined;
  const price =
    seasonal === undefined
      ? (uplift ?? tariff.nightly)
      : uplift === undefined
        ? seasonal
        : Math.max(1, Math.round((seasonal * uplift) / tariff.nightly));
  return { price, source: uplift ? ('weekend' as const) : seasonal === undefined ? ('base' as const) : ('season' as const) };
}

/** Writes one cell, dropping it (and an empty row) when the value is cleared. */
export function setTariffCell(rows: TariffRow[], unitId: string | undefined, key: TariffKey, value: number | undefined): TariffRow[] {
  const prior = rows.find((r) => (r.unitId || undefined) === unitId) ?? (unitId ? { unitId } : {});
  const next: TariffRow = { ...prior };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return putRow(rows, unitId, next);
}

export function setTariffParent(rows: TariffRow[], unitId: string, parentId: string | undefined): TariffRow[] {
  const next: TariffRow = { ...(rows.find((r) => r.unitId === unitId) ?? { unitId }) };
  if (parentId && parentId !== unitId) next.parentId = parentId;
  else delete next.parentId;
  return putRow(rows, unitId, next);
}

function putRow(rows: TariffRow[], unitId: string | undefined, next: TariffRow) {
  const used = !!next.parentId || TARIFF_KEYS.some((k) => next[k] !== undefined);
  const index = rows.findIndex((r) => (r.unitId || undefined) === unitId);
  if (index < 0) return used ? [...rows, next] : rows;
  return used ? rows.map((r, i) => (i === index ? next : r)) : rows.filter((_, i) => i !== index);
}
