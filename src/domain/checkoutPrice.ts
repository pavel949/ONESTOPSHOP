// A missing price is unavailable for checkout. Zero is not a quote.
export function listedUsd(value: number | undefined | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? value : 0;
}

export function charterGrossUsd(
  charter: { pricePerDay: number; pricePerWeek: number },
  days: number
): number {
  if (!Number.isInteger(days) || days < 1 || days > 60) return 0;
  const rate = days >= 7 ? listedUsd(charter.pricePerWeek) / 7 : listedUsd(charter.pricePerDay);
  return Math.round(rate * days);
}
