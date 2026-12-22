import {commissionUsd,CENT_PRECISION} from './commissionMoney';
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
  thbPerUsd?: number;
}): number {
  const { checkInDate, nights, baseNightlyRate, rateCard, unitId, thbPerUsd } = params;
  if (!Number.isFinite(Number(baseNightlyRate)) || Number(baseNightlyRate) <= 0) return 0;
  const quote = calculateAirbnbStayQuote({
    checkInDate,
    nights,
    guestsCount: 1,
    baseNightlyRate: Number(baseNightlyRate),
    rateCard,
    unitId,
    thbPerUsd,
  });
  const afterLos = Math.max(1, quote.subtotalUsd - quote.losDiscountUsd);
  const bestPromoPct = Math.max(rateCard?.earlyBirdDiscountPct ?? 0, rateCard?.lastMinuteDiscountPct ?? 0, 0);
  const afterPromo = afterLos - Math.round(afterLos * (bestPromoPct / 100));
  return Math.max(0, Math.round(afterPromo + quote.cleaningFee) - ROUNDING_TOLERANCE_USD);
}

function cents(n: number): number {
  const value = Math.round(n * 100);
  return n >= 0 && Number.isSafeInteger(value) && value / 100 === n ? value : NaN;
}

/** With every invoice present, discounts must reconcile to the gross-to-net difference. */
export function discountWithinSession(params: {
  sessionGrossUsd: number;
  sessionNetUsd: number;
  invoiceDiscounts: number[];
  invoiceCount: number;
}): boolean {
  const allowed = cents(params.sessionGrossUsd) - cents(params.sessionNetUsd);
  const claimed = params.invoiceDiscounts.reduce((s, d) => s + cents(d), 0);
  return params.invoiceCount === params.invoiceDiscounts.length &&
    params.invoiceCount > 0 && Number.isSafeInteger(claimed) && claimed === allowed;
}

/** Commission and payout must add up to the amount, and the partner never receives more than was paid. */
export function splitIsConsistent(inv: { amount: number; platformCommission?: number; providerPayout?: number }): boolean {
  if (inv.platformCommission === undefined || inv.providerPayout === undefined)
    return inv.platformCommission === undefined && inv.providerPayout === undefined;
  const { amount, platformCommission: fee, providerPayout: payout } = inv;
  return cents(fee) + cents(payout) === cents(amount);
}

/** The vertical a rental booking belongs to; mirrors how the browser classifies it. */
export function rentalVertical(durationUnit: string | undefined, count: number): 'long_term_rental' | 'short_term_rental' {
  return durationUnit === 'months' || count >= 28 ? 'long_term_rental' : 'short_term_rental';
}

/**
 * Which commission rate applies: the offer's own rate, then the partner agreement, then the
 * catalogue section, then the registry default for the vertical. Mirrors resolveCommission in the
 * browser, which the server must not trust for its own answer.
 */
export function expectedCommissionPct(p: { registryDefaultPct: number; categoryPct?: unknown; partnerOverridePct?: unknown; listingOverridePct?: unknown }): number {
  const ok = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const pct = [p.listingOverridePct, p.partnerOverridePct, p.categoryPct].find(ok) ?? p.registryDefaultPct;
  return Math.min(50, Math.max(0, pct));
}

/** Invoices issued before the partner agreement took precedence over the catalogue section. */
export const PARTNER_FIRST_SINCE = Date.parse('2026-12-23T00:00:00Z');

/** Server time an invoice was created: the rules stamp `createdAt`, a buyer cannot backdate it. */
export const issuedAt = (invoice: unknown): number | undefined => {
  const at = (invoice as { createdAt?: { toMillis?: () => number } } | null)?.createdAt;
  return typeof at?.toMillis === 'function' ? at.toMillis() : undefined;
};

/** Rates an invoice may carry. An older one also matches the order it was issued under (section before partner). */
export function acceptedCommissionPcts(p: Parameters<typeof expectedCommissionPct>[0], issued: number | undefined): number[] {
  const current = expectedCommissionPct(p);
  if (issued === undefined || issued >= PARTNER_FIRST_SINCE) return [current];
  return [current, expectedCommissionPct({ ...p, partnerOverridePct: p.categoryPct ?? p.partnerOverridePct })];
}

/** A catalogue section stores its rate as a fraction (0.15). Returns percent (15) or undefined when unset. */
export function categoryCommissionPct(rate: unknown): number | undefined {
  return typeof rate === 'number' && Number.isFinite(rate) && rate >= 0 ? Math.round(rate * 1000) / 10 : undefined;
}

/** Match the cent fee and two-decimal rate used by resolveCommission. */
export function commissionIsSufficient(p: { amount: number; platformCommission: number | undefined; ratePct: number }): boolean {
  if (p.platformCommission === undefined) return true; // legacy invoice without a split
  if (!Number.isFinite(p.ratePct) || p.ratePct < 0 || p.ratePct > 50 || !Number.isSafeInteger(cents(p.amount))) return false;
  const fee = commissionUsd(p.amount,p.ratePct,CENT_PRECISION);
  return cents(p.platformCommission) >= cents(fee);
}
