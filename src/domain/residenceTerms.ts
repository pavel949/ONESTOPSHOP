import type { PropertyRateCard, PropertyComplex } from '../types';

import { destinationDay, destinationZone } from './destinationClock';
import { tariffFor, unitScope } from './tariffs';
import { getThbPerUsd } from './seasonRules';

export type StayPolicy = NonNullable<
  PropertyRateCard['bookingPolicies']
>[number];

function stayPolicy(
  card?: PropertyRateCard,
  unitId?: string,
): StayPolicy {
  const rows = Array.isArray(card?.bookingPolicies) ? card.bookingPolicies : [];
  const general = rows.find((r) => r && !r.unitId);
  let result: StayPolicy = { ...general };
  // Category first, then the unit itself: the closest level wins field by field.
  for (const id of unitScope(card, unitId).reverse()) {
    const local = rows.find((r) => r && r.unitId === id);
    if (!local) continue;
    result = { ...result, ...local };
    if (local.shortCancellation) result.shortTerms = local.shortTerms;
    if (local.longCancellation) result.longTerms = local.longTerms;
    if (local.noticeDays !== undefined) result.cutoff = local.cutoff;
  }
  return result;
}

// Advance notice counts calendar days in the destination. The cutoff is exclusive.
export function bookingNotice(
  card: PropertyRateCard | undefined,
  date: string,
  unitId?: string,
  destinationId?: string,
  now = new Date(),
) {
  const policy = stayPolicy(card, unitId);
  const days = policy.noticeDays ?? card?.advanceNoticeDays ?? 0;
  const cutoff = policy.cutoff ?? '';
  const today = destinationDay(destinationId, now);
  const delta = (Date.parse(date) - Date.parse(today)) / 86400000;
  const invalid =
    !Number.isSafeInteger(days) ||
    days < 0 ||
    !Number.isInteger(delta) ||
    (!!cutoff && !/^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff));
  const pastCutoff =
    !!cutoff &&
    delta === 0 &&
    new Intl.DateTimeFormat('en-GB', {
      timeZone: destinationZone(destinationId),
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now) >= cutoff;
  return { days, cutoff, closed: invalid || delta < days || pastCutoff };
}

// Windows refer to arrival dates, inclusive. They never reopen a closed date.
export function arrivalTerms(
  card: PropertyRateCard | undefined,
  date: string,
  unitId?: string,
) {
  const windows = Array.isArray(card?.bookingWindows)
    ? card.bookingWindows
    : [];
  const scopes = unitScope(card, unitId);
  const matching = windows.filter(
    (w) =>
      w &&
      w.startDate <= date &&
      date <= w.endDate &&
      (!w.unitId || scopes.includes(w.unitId)),
  );
  const general = matching.filter((w) => !w.unitId).at(-1);
  const specific =
    matching.filter((w) => w.unitId === unitId && w.unitId).at(-1) ??
    matching.filter((w) => w.unitId).at(-1);
  return {
    minNights: Math.max(
      1,
      tariffFor(card, unitId).minNights ?? card?.minNights ?? 1,
      general?.minNights ?? 1,
      specific?.minNights ?? 1,
    ),
    notes: [general?.label, specific?.label].filter(
      (s): s is string => typeof s === 'string' && !!s.trim(),
    ),
  };
}

/** Refundable deposit of the closest tariff level, in dollars like the rest of the booking record. */
export function depositUsd(card: PropertyRateCard | undefined, unitId?: string) {
  const thb = tariffFor(card, unitId).deposit;
  return thb !== undefined ? Math.round((thb / getThbPerUsd()) * 100) / 100 : (card?.securityDeposit ?? 0);
}

export function rentalSnapshot(
  property: Pick<PropertyComplex, 'rateCard' | 'unitSummaries' | 'houseRules'>,
  date: string,
  unitId?: string,
  nights = 1,
) {
  const card = property.rateCard;
  const policy = stayPolicy(card, unitId);
  const long = nights >= 28;
  const key = long ? 'longCancellation' : 'shortCancellation';
  const text = long ? 'longTerms' : 'shortTerms';
  const unit = property.unitSummaries?.find((u) => u.unitId === unitId);
  return {
    ...arrivalTerms(card, date, unitId),
    date,
    common: property.houseRules ?? [],
    unit: unit?.unitHouseRules ?? [],
    cancellation: policy[key] ?? card?.cancellationPolicy ?? 'unspecified',
    cancellationDetails: policy[text] ?? '',
    notice: {
      days: policy.noticeDays ?? card?.advanceNoticeDays ?? 0,
      cutoff: policy.cutoff ?? '',
    },
    depositUsd: depositUsd(card, unitId),
    utilities: card?.utilityBillingMode ?? 'unspecified',
  };
}
