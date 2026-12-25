import type { CalendarDateOverride, PropertyRateCard } from '../types';
import { copyRates } from './seasonRules';
import { TARIFF_KEYS, validTariffCell, type TariffRow } from './tariffs';
import type { StayPolicy } from './residenceTerms';

export type RateRows = {
  rules: CalendarDateOverride[];
  bahtRates: NonNullable<PropertyRateCard['bahtRates']>;
  bookingPolicies: StayPolicy[];
};

export type RatePreset = {
  rules: CalendarDateOverride[];
  bahtRate?: Omit<RateRows['bahtRates'][number], 'unitId' | 'parentId'>;
  bookingPolicy?: Omit<StayPolicy, 'unitId'>;
};
export type Extras = { base: boolean; policy: boolean };

const policies = ['flexible', 'moderate', 'strict', 'non_refundable'];

function cleanRate(rate: RatePreset['bahtRate']) {
  if (!rate) return;
  const clean: Omit<TariffRow, 'unitId' | 'parentId'> = {};
  for (const key of TARIFF_KEYS) {
    if (rate[key] === undefined) continue;
    if (!validTariffCell(key, rate[key])) return;
    clean[key] = rate[key];
  }
  return Object.keys(clean).length ? clean : undefined;
}

function cleanPolicy(row: StayPolicy | undefined) {
  if (!row) return;
  const result: RatePreset['bookingPolicy'] = {};
  for (const period of ['short', 'long'] as const) {
    const key = `${period}Cancellation` as const;
    const text = `${period}Terms` as const;
    const policy = row[key],
      terms = row[text];
    if (policy !== undefined) {
      if (!policies.includes(policy)) return;
      result[key] = policy;
    }
    if (terms !== undefined) {
      if (!policy || typeof terms !== 'string' || terms.length > 400) return;
      result[text] = terms;
    }
  }
  if (row.noticeDays !== undefined) {
    if (
      !Number.isInteger(row.noticeDays) ||
      row.noticeDays < 0 ||
      row.noticeDays > 30
    )
      return;
    result.noticeDays = row.noticeDays;
  }
  if (row.cutoff !== undefined) {
    if (
      row.noticeDays !== 0 ||
      typeof row.cutoff !== 'string' ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.cutoff)
    )
      return;
    result.cutoff = row.cutoff;
  }
  return Object.keys(result).length ? result : undefined;
}

// A preset describes one calendar row only. Inheritance is evaluated at the destination.
export function ratePreset(
  rows: RateRows,
  unitId: string | undefined,
  extras: Extras,
): RatePreset {
  const bahtRate =
    extras.base && cleanRate(rows.bahtRates.find((r) => r.unitId === unitId));
  const bookingPolicy =
    extras.policy &&
    cleanPolicy(rows.bookingPolicies.find((r) => r.unitId === unitId));
  return {
    rules: copyRates(
      rows.rules.filter((r) => r.unitId === unitId),
      undefined,
      'preset',
    ),
    ...(bahtRate ? { bahtRate } : {}),
    ...(bookingPolicy ? { bookingPolicy } : {}),
  };
}

export function applyRatePreset(
  rows: RateRows,
  set: RatePreset,
  unitId: string | undefined,
  extras: Extras,
  batch: string,
): RateRows | 'invalid' | 'limit' {
  const bahtRate =
    extras.base && set.bahtRate ? cleanRate(set.bahtRate) : undefined;
  const bookingPolicy =
    extras.policy && set.bookingPolicy
      ? cleanPolicy(set.bookingPolicy)
      : undefined;
  if (
    (extras.base && set.bahtRate && !bahtRate) ||
    (extras.policy && set.bookingPolicy && !bookingPolicy)
  )
    return 'invalid';
  if (
    !Array.isArray(set.rules) ||
    set.rules.some((r) => typeof r?.id !== 'string')
  )
    return 'invalid';
  const added = copyRates(set.rules, unitId, batch);
  if (!added.length && !bahtRate && !bookingPolicy) return 'invalid';
  if (rows.rules.length + added.length > 365) return 'limit';
  const target = unitId ? { unitId } : {};
  // A copied tariff never moves the unit to another category.
  const parentId = unitId && rows.bahtRates.find((r) => r.unitId === unitId)?.parentId;
  return {
    rules: [...rows.rules, ...added],
    bahtRates: bahtRate
      ? [
          ...rows.bahtRates.filter((r) => r.unitId !== unitId),
          { ...bahtRate, ...target, ...(parentId ? { parentId } : {}) },
        ]
      : rows.bahtRates,
    bookingPolicies: bookingPolicy
      ? [
          ...rows.bookingPolicies.filter((r) => r.unitId !== unitId),
          { ...bookingPolicy, ...target },
        ]
      : rows.bookingPolicies,
  };
}
