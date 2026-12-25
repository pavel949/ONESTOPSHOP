/**
 * Thai property rules as pure functions. No Firebase, no UI: the studio, the storefront,
 * the server ledger and the tests all call the same code, so a rule is written once.
 *
 * The numbers live in THAI_RULES with a review date. They come from secondary legal sources
 * and must be confirmed by a Thai lawyer before launch; change them here, not in components.
 */
import type {
  DealMode,
  ForeignQuota,
  LegalProfile,
  OwnershipType,
  PropertyClass,
  RentOffer,
  Tenure,
  UnitOffer,
} from '../types';

export const THAI_RULES = {
  reviewedAt: '2026-12-11',
  /** Under 30 days a rental counts as hotel service and needs a hotel licence. */
  hotelActMinStayDays: 30,
  /** Leases above 3 years must be registered at the Land Department (in Thai). */
  unregisteredLeaseMaxDays: 365 * 3,
  /** Statutory maximum registered lease term. Renewals are not enforceable by law. */
  maxLeaseYears: 30,
  foreignCondoQuota: 0.49,
  transferFeePct: 0.02,
  /** 3% specific business tax + 10% municipal on top, if the seller held it under 5 years. */
  specificBusinessTaxPct: 0.033,
  stampDutyPct: 0.005,
  specificTaxHoldYears: 5,
  leaseRegistrationPct: 0.011,
} as const;

export type StayBand = 'short' | 'mid' | 'long';

/** The rental band is derived from the minimum stay, never stored as a separate mode. */
export function stayBand(minStayDays: number): StayBand {
  if (minStayDays < 30) return 'short';
  if (minStayDays < 365) return 'mid';
  return 'long';
}

/** Shortest stay the platform allows for this project. */
export function verifiedReview(value?:string):boolean {
  if(!value || !/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const ms=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===value && ms<=Date.now();
}

export function minAllowedStayDays(legal?: LegalProfile): number {
  // A licence only counts once an admin has verified it (reviewedAt), as in the Firestore rules.
  return legal?.rentalLicense === 'hotel_licensed' && verifiedReview(legal.reviewedAt) ? 1 : THAI_RULES.hotelActMinStayDays;
}

/** [start, end) of a booking in ISO dates. Clamp a calendar month to its last valid day. */
export function stayRange(
  checkInDate: string,
  count: number,
  unit: 'days' | 'months'
): { start: string; end: string; days: number } | null {
  const start = new Date(`${checkInDate}T00:00:00Z`);
  if (!Number.isInteger(count) || count <= 0 || Number.isNaN(start.getTime()) ||
      start.toISOString().slice(0, 10) !== checkInDate) return null;
  const end = new Date(start);
  if (unit === 'months') {
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + count + 1, 0);
    end.setUTCDate(Math.min(start.getUTCDate(), end.getUTCDate()));
  } else end.setUTCDate(end.getUTCDate() + count);
  if (!Number.isFinite(end.getTime())) return null;
  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    days: (end.getTime() - start.getTime()) / 86_400_000,
  };
}

export function rangesOverlap(a: { start: string; end: string }, b: { start: string; end: string }): boolean {
  return a.start < b.end && b.start < a.end;
}

export interface RentOfferCheck {
  ok: boolean;
  /** Stable code for i18n in the UI. */
  code?: 'below_hotel_act_minimum' | 'max_below_min' | 'no_price';
  minAllowed: number;
}

export function checkRentOffer(offer: RentOffer, legal?: LegalProfile): RentOfferCheck {
  const minAllowed = minAllowedStayDays(legal);
  if (offer.minStayDays < minAllowed) return { ok: false, code: 'below_hotel_act_minimum', minAllowed };
  if (offer.maxStayDays !== undefined && offer.maxStayDays < offer.minStayDays) {
    return { ok: false, code: 'max_below_min', minAllowed };
  }
  if (!(offer.pricePerNight || offer.pricePerMonth || offer.pricePerYear)) {
    return { ok: false, code: 'no_price', minAllowed };
  }
  return { ok: true, minAllowed };
}

/** Lowest minStay across rent offers, or undefined when nothing is for rent. */
export function minRentStayDays(offers: UnitOffer[] = []): number | undefined {
  const days = offers.filter((o): o is RentOffer => o.mode === 'rent').map((o) => o.minStayDays);
  return days.length ? Math.min(...days) : undefined;
}

/** Legacy deal modes that the existing storefront filters still read. */
export function dealModesFromOffers(offers: UnitOffer[]): DealMode[] {
  const modes = new Set<DealMode>();
  for (const o of offers) {
    if (o.mode === 'rent') modes.add(o.minStayDays >= 90 ? 'rent_long' : 'rent_short');
    else modes.add(o.kind === 'new' ? 'buy_new' : o.kind === 'assignment' ? 'buy_assignment' : 'buy_resale');
  }
  return [...modes];
}

/** A lease longer than 3 years has to be registered. */
export function leaseNeedsRegistration(days: number): boolean {
  return days > THAI_RULES.unregisteredLeaseMaxDays;
}

export function quotaUsedPct(q: ForeignQuota): number {
  return q.totalSqm > 0 ? Math.min(100, (q.foreignSqm / q.totalSqm) * 100) : 100;
}

export function quotaRemainingSqm(q: ForeignQuota): number {
  return Math.max(0, q.totalSqm * THAI_RULES.foreignCondoQuota - q.foreignSqm);
}

/** Freehold is open to a foreigner only while the unit still fits inside the quota. */
export function canBuyCondoFreehold(q: ForeignQuota | undefined, unitSqm: number): boolean {
  if (!q) return false; // unknown quota is treated as closed until the developer confirms in writing
  return quotaRemainingSqm(q) >= unitSqm;
}

const CONDO_LIKE: ReadonlyArray<string> = ['condo', 'serviced_apartment', 'hotel', 'resort'];

/** Tenure options a foreign buyer can legally use for this kind of asset. */
export function foreignTenureOptions(
  propertyClass: PropertyClass,
  quota: ForeignQuota | undefined,
  unitSqm: number
): Tenure[] {
  if (CONDO_LIKE.includes(propertyClass)) {
    return canBuyCondoFreehold(quota, unitSqm) ? ['freehold', 'leasehold_30'] : ['leasehold_30'];
  }
  // Villas, townhouses and land: foreigners cannot hold the land itself, and a nominee company is not a way around it.
  return ['leasehold_30'];
}

export type TenureBasis = 'land' | 'quota_open' | 'quota_full' | 'quota_unknown' | 'stated_leasehold';

/**
 * What a public page may say about buying. An unknown quota is reported as unknown, never as sold out,
 * and the form stated for the project itself is not contradicted.
 */
export function publicTenure(p: {
  propertyClass: PropertyClass;
  ownershipType?: OwnershipType;
  quota?: ForeignQuota;
  unitSqm: number;
}): { options: Tenure[]; basis: TenureBasis } {
  if (!CONDO_LIKE.includes(p.propertyClass)) return { options: ['leasehold_30'], basis: 'land' };
  if (p.quota) {
    const options = foreignTenureOptions(p.propertyClass, p.quota, p.unitSqm);
    return { options, basis: options.includes('freehold') ? 'quota_open' : 'quota_full' };
  }
  if (p.ownershipType === 'leasehold') return { options: ['leasehold_30'], basis: 'stated_leasehold' };
  return { options: ['freehold', 'leasehold_30'], basis: 'quota_unknown' };
}

interface CostLine {
  key: 'transfer_fee' | 'seller_tax' | 'lease_registration';
  amount: number;
  /** Customary split; always negotiable. */
  payer: 'buyer' | 'seller' | 'split';
  buyerShare: number;
}

export interface PurchaseCosts {
  lines: CostLine[];
  buyerTotal: number;
  /** Buyer total as a share of the price. */
  buyerPct: number;
}

export function estimatePurchaseCosts(params: {
  price: number;
  tenure: Tenure;
  appraisedValue?: number;
  sellerHeldYears?: number;
}): PurchaseCosts {
  const { price, tenure } = params;
  const base = params.appraisedValue && params.appraisedValue > 0 ? params.appraisedValue : price;
  const lines: CostLine[] = [];

  if (tenure === 'leasehold_30') {
    const amount = Math.round(price * THAI_RULES.leaseRegistrationPct);
    lines.push({ key: 'lease_registration', amount, payer: 'split', buyerShare: Math.round(amount / 2) });
  } else {
    const transfer = Math.round(base * THAI_RULES.transferFeePct);
    lines.push({ key: 'transfer_fee', amount: transfer, payer: 'split', buyerShare: Math.round(transfer / 2) });
  }

  const heldYears = params.sellerHeldYears ?? 0;
  const sellerTax =
    heldYears < THAI_RULES.specificTaxHoldYears
      ? Math.round(price * THAI_RULES.specificBusinessTaxPct)
      : Math.round(price * THAI_RULES.stampDutyPct);
  lines.push({ key: 'seller_tax', amount: sellerTax, payer: 'seller', buyerShare: 0 });

  const buyerTotal = lines.reduce((sum, l) => sum + l.buyerShare, 0);
  return { lines, buyerTotal, buyerPct: price > 0 ? (buyerTotal / price) * 100 : 0 };
}

export type Intent = 'stay' | 'relocate' | 'buy';

/** Does an offer answer what the visitor wants to do? */
function offerMatchesIntent(offer: UnitOffer, intent: Intent): boolean {
  if (intent === 'buy') return offer.mode === 'sale';
  if (offer.mode !== 'rent') return false;
  const band = stayBand(offer.minStayDays);
  return intent === 'stay' ? band === 'short' : band !== 'short';
}

/** Offers of this project a visitor with this intent can actually use. */
export function offersForIntent(offers: UnitOffer[], intent: Intent): UnitOffer[] {
  return offers.filter((o) => offerMatchesIntent(o, intent));
}


/**
 * Builds the offers of one unit type from the plain price fields the studio edits.
 * A nightly offer is created only when the project's licence allows stays under 30 days,
 * so a residential condo can never end up with one by accident.
 */
export function offersFromPrices(p: {
  pricePerNight: number;
  pricePerMonth: number;
  salePrice: number;
  minLeaseMonths?: number;
  dealModes: DealMode[];
  legal?: LegalProfile;
  propertyClass: PropertyClass;
  unitSqm?: number;
  quota?: ForeignQuota;
}): UnitOffer[] {
  const offers: UnitOffer[] = [];
  const wantsShort = p.dealModes.includes('rent_short');
  const wantsLong = p.dealModes.includes('rent_long');
  if (wantsShort && p.pricePerNight > 0 && minAllowedStayDays(p.legal) <= 1) {
    offers.push({ mode: 'rent', minStayDays: 1, maxStayDays: 29, pricePerNight: p.pricePerNight });
  }
  if ((wantsShort || wantsLong) && p.pricePerMonth > 0) {
    const months = Math.max(1, p.minLeaseMonths ?? 1);
    offers.push({ mode: 'rent', minStayDays: Math.max(THAI_RULES.hotelActMinStayDays, months * 30), pricePerMonth: p.pricePerMonth });
  }
  const wantsNew = p.dealModes.includes('buy_new');
  if ((wantsNew || p.dealModes.includes('buy_resale') || p.dealModes.includes('buy_assignment')) && p.salePrice > 0) {
    offers.push({
      mode: 'sale',
      kind: wantsNew ? 'new' : p.dealModes.includes('buy_resale') ? 'resale' : 'assignment',
      price: p.salePrice,
      tenures: foreignTenureOptions(p.propertyClass, p.quota, p.unitSqm ?? 0),
    });
  }
  return offers;
}

/** Room categories (hotel-like classes) versus developer layouts. */
export function unitKindFor(propertyClass: PropertyClass): 'room_category' | 'layout' {
  return ['hotel', 'resort', 'serviced_apartment'].includes(propertyClass) ? 'room_category' : 'layout';
}
