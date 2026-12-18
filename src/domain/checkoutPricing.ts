import type { PlatformPromotion } from '../types';

export const MAX_CHECKOUT_PERCENT = 40;

export const BUILTIN_PROMO_RATES: Readonly<Record<string, number>> = {
  PHUKET12: 12,
  YACHT10: 10,
  BALI10: 10,
  VIP5: 5,
  RESIDENT8: 8,
};

// One manually entered code, optionally preceded by the bundle marker.
// Never silently truncate a second code or turn invalid input into a valid promo.
export function validCheckoutPromo(code: string) {
  if (!code) return true;
  if (code.length > 48 || !/^[A-Z0-9_-]+(?:\+[A-Z0-9_-]+)?$/.test(code))
    return false;
  const [first, second] = code.split('+');
  return !second || (first === 'BUNDLE5' && second !== first);
}

export function promoForDisplay(
  raw: string,
  promotions: PlatformPromotion[] = [],
  today = new Date().toISOString().slice(0, 10),
) {
  const code = raw.trim().toUpperCase();
  if (
    !code ||
    !validCheckoutPromo(code) ||
    code.includes('+') ||
    code === 'BUNDLE5'
  )
    return 0;
  const records = promotions.filter(
    (p) => p.promoCode?.trim().toUpperCase() === code,
  );
  return Math.min(MAX_CHECKOUT_PERCENT, Math.round(promoCodePct(code, records, today)));
}

export type PromoRecord = Partial<
  Pick<PlatformPromotion, 'isActive' | 'startDate' | 'endDate' | 'discountPct'>
>;

/**
 * Percentage for one code. When the Promo Manager holds any record for the code
 * (active or not), the records decide, so an admin can change or switch off a code.
 * The built-in rate applies only to a code with no record at all.
 */
export function promoCodePct(
  code: string,
  records: PromoRecord[],
  today: string,
): number {
  if (!records.length)
    return Object.hasOwn(BUILTIN_PROMO_RATES, code) ? BUILTIN_PROMO_RATES[code] : 0;
  let best = 0;
  for (const p of records) {
    if (
      p.isActive !== true ||
      (p.startDate && p.startDate > today) ||
      (p.endDate && p.endDate < today) ||
      typeof p.discountPct !== 'number' ||
      !Number.isFinite(p.discountPct)
    )
      continue;
    best = Math.max(best, Math.min(80, Math.max(0, p.discountPct)));
  }
  return best;
}

/** Keep whole-dollar basket allocation unchanged. Fractional stay quotes settle to cents. */
export function checkoutTotals(grossUsd: number, appliedPct: number) {
  const grossCents = Math.round(grossUsd * 100);
  const pct = Math.min(
    MAX_CHECKOUT_PERCENT,
    Math.max(0, Math.round(appliedPct)),
  );
  const scale = grossCents % 100 === 0 ? 100 : 1;
  const discountCents = Math.min(
    Math.round((grossCents * pct) / (100 * scale)) * scale,
    Math.max(0, grossCents - 100),
  );
  return {
    discountUsd: discountCents / 100,
    netAmountUsd: (grossCents - discountCents) / 100,
  };
}

/** Mirror checkoutFx. Start with cents to preserve exact THB conversion at the live FX rate. */
export function checkoutBaht(amountUsd: number, thbPerUsd: number) {
  return Math.round(Math.round(amountUsd * 100) * thbPerUsd) / 100;
}
