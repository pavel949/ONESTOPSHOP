import type { PropertyRateCard, PropertyComplex } from '../types';

// Windows refer to arrival dates, inclusive. They never reopen a closed date.
export function arrivalTerms(
  card: PropertyRateCard | undefined,
  date: string,
  unitId?: string,
) {
  const windows = Array.isArray(card?.bookingWindows)
    ? card.bookingWindows
    : [];
  const matching = windows.filter(
    (w) =>
      w &&
      w.startDate <= date &&
      date <= w.endDate &&
      (!w.unitId || w.unitId === unitId),
  );
  const general = matching.filter((w) => !w.unitId).at(-1);
  const specific = matching.filter((w) => w.unitId).at(-1);
  return {
    minNights: Math.max(
      1,
      card?.minNights ?? 1,
      general?.minNights ?? 1,
      specific?.minNights ?? 1,
    ),
    notes: [general?.label, specific?.label].filter(
      (s): s is string => typeof s === 'string' && !!s.trim(),
    ),
  };
}

export function rentalSnapshot(
  property: Pick<PropertyComplex, 'rateCard' | 'unitSummaries' | 'houseRules'>,
  date: string,
  unitId?: string,
) {
  const card = property.rateCard;
  const unit = property.unitSummaries?.find((u) => u.unitId === unitId);
  return {
    ...arrivalTerms(card, date, unitId),
    date,
    common: property.houseRules ?? [],
    unit: unit?.unitHouseRules ?? [],
    cancellation: card?.cancellationPolicy ?? 'unspecified',
    depositUsd: card?.securityDeposit ?? 0,
    utilities: card?.utilityBillingMode ?? 'unspecified',
  };
}
