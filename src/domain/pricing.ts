import { calculateAirbnbStayQuote } from '../utils/pricingCalendar';
import type { PropertyRateCard } from '../types';

/**
 * Lowest total (USD, before any promo code) a guest can legitimately owe for a stay.
 * The server uses these floors when settling: an invoice whose gross amount is below the floor
 * was priced by something other than the listing, and goes to manual review.
 *
 * Floors are deliberately lower bounds, never exact quotes: they assume the fewest guests (no
 * extra-guest fee) and the largest date-dependent promo the rate card could grant, because the
 * early-bird and last-minute windows shift between the moment of booking and settlement.
 */

const ROUNDING_TOLERANCE_USD = 1;

export function minimumLongStayTotal(pricePerMonth: number, months: number): number {
  const rate = Number(pricePerMonth);
  const count = Math.max(1, Math.round(Number(months) || 1));
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  return Math.max(0, Math.round(rate * count) - ROUNDING_TOLERANCE_USD);
}

export function minimumShortStayTotal(params: {
  checkInDate: string;
  nights: number;
  baseNightlyRate: number;
  rateCard?: PropertyRateCard;
  unitId?: string;
}): number {
  const { checkInDate, nights, baseNightlyRate, rateCard, unitId } = params;
  if (!Number.isFinite(Number(baseNightlyRate)) || Number(baseNightlyRate) <= 0) return 0;
  const quote = calculateAirbnbStayQuote({
    checkInDate,
    nights,
    guestsCount: 1,
    baseNightlyRate: Number(baseNightlyRate),
    rateCard,
    unitId,
  });
  const afterLos = Math.max(1, quote.subtotalUsd - quote.losDiscountUsd);
  const bestPromoPct = Math.max(rateCard?.earlyBirdDiscountPct ?? 0, rateCard?.lastMinuteDiscountPct ?? 0, 0);
  const afterPromo = afterLos - Math.round(afterLos * (bestPromoPct / 100));
  return Math.max(0, Math.round(afterPromo + quote.cleaningFee) - ROUNDING_TOLERANCE_USD);
}

/** Discount an invoice may carry: what the server-resolved promo on the payment session allows. */
export function discountWithinSession(params: {
  sessionGrossUsd: number;
  sessionNetUsd: number;
  invoiceDiscounts: number[];
  invoiceCount: number;
}): boolean {
  const allowed = Math.max(0, params.sessionGrossUsd - params.sessionNetUsd);
  const claimed = params.invoiceDiscounts.reduce((s, d) => s + Math.max(0, Number(d) || 0), 0);
  return claimed <= allowed + params.invoiceCount; // one dollar of rounding per invoice
}

/** Commission and payout must add up to the amount, and the partner never receives more than was paid. */
export function splitIsConsistent(inv: { amount: number; platformCommission?: number; providerPayout?: number }): boolean {
  if (inv.platformCommission === undefined || inv.providerPayout === undefined) return true;
  const { amount, platformCommission: fee, providerPayout: payout } = inv;
  if (![amount, fee, payout].every((n) => Number.isFinite(Number(n)))) return false;
  if (fee < 0 || payout < 0 || payout > amount) return false;
  return Math.abs(fee + payout - amount) <= 0.05;
}
