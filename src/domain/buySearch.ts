import type { DealMode, PropertyComplex } from '../types';

/**
 * Buyer search criteria shared by the hero search and the purchase marketplace. Every list is a
 * multi-select; an empty list means "any". `advise` is the "recommend something" intent: the buyer
 * has not decided, so no filter is applied and the result is ranked by value instead.
 */
export type BuyKind = 'new_build' | 'assignment' | 'resale';
export type BuyHomeType = 'villa' | 'condo';

export interface PriceBand {
  id: string;
  minUsd: number;
  /** Exclusive upper bound; Infinity for the top band. */
  maxUsd: number;
}

export const PRICE_BANDS: PriceBand[] = [
  { id: 'b1', minUsd: 0, maxUsd: 150_000 },
  { id: 'b2', minUsd: 150_000, maxUsd: 300_000 },
  { id: 'b3', minUsd: 300_000, maxUsd: 600_000 },
  { id: 'b4', minUsd: 600_000, maxUsd: 1_200_000 },
  { id: 'b5', minUsd: 1_200_000, maxUsd: Infinity },
];

export interface BuyCriteria {
  areas: string[];
  kinds: BuyKind[];
  homeTypes: BuyHomeType[];
  priceBands: string[];
  /** Only projects that sell on an instalment (developer payment plan). */
  installment: boolean;
  advise: boolean;
}

export const EMPTY_BUY_CRITERIA: BuyCriteria = {
  areas: [],
  kinds: [],
  homeTypes: [],
  priceBands: [],
  installment: false,
  advise: false,
};

export function isBuyCriteriaEmpty(c: BuyCriteria): boolean {
  return !c.areas.length && !c.kinds.length && !c.homeTypes.length && !c.priceBands.length && !c.installment && !c.advise;
}

export const SALE_MODES: DealMode[] = ['buy_new', 'buy_resale', 'buy_assignment'];

export function isForSale(dealModes: DealMode[]): boolean {
  return dealModes.some((m) => SALE_MODES.includes(m));
}

/** The kinds of purchase a listing offers. */
export function buyKindsOf(c: Pick<PropertyComplex, 'dealModes'>): BuyKind[] {
  const kinds: BuyKind[] = [];
  if (c.dealModes.includes('buy_new')) kinds.push('new_build');
  if (c.dealModes.includes('buy_assignment')) kinds.push('assignment');
  if (c.dealModes.includes('buy_resale')) kinds.push('resale');
  return kinds;
}

const HOME_TYPE_CLASSES: Record<BuyHomeType, string[]> = {
  villa: ['villa', 'townhouse'],
  condo: ['condo', 'serviced_apartment', 'resort'],
};

export function homeTypeOf(propertyClass: string): BuyHomeType | null {
  for (const [type, classes] of Object.entries(HOME_TYPE_CLASSES) as Array<[BuyHomeType, string[]]>) {
    if (classes.includes(propertyClass)) return type;
  }
  return null;
}

/** True when the developer sells on a payment plan rather than 100% up front. */
export function offersInstallment(c: Pick<PropertyComplex, 'newDevelopmentSpecs'>): boolean {
  const specs = c.newDevelopmentSpecs;
  if (!specs) return false;
  return (specs.paymentPlanSteps?.length || 0) > 1 || (typeof specs.downPaymentPct === 'number' && specs.downPaymentPct > 0 && specs.downPaymentPct < 100);
}

export function matchesBuyCriteria(
  c: PropertyComplex,
  crit: BuyCriteria,
  salePriceUsd: number
): boolean {
  if (crit.advise) return isForSale(c.dealModes);
  if (crit.areas.length && !crit.areas.includes(String(c.area))) return false;
  if (crit.kinds.length) {
    const kinds = buyKindsOf(c);
    if (!crit.kinds.some((k) => kinds.includes(k))) return false;
  }
  if (crit.homeTypes.length) {
    const type = homeTypeOf(String(c.propertyClass));
    if (!type || !crit.homeTypes.includes(type)) return false;
  }
  if (crit.priceBands.length) {
    const inBand = crit.priceBands.some((id) => {
      const band = PRICE_BANDS.find((b) => b.id === id);
      return band ? salePriceUsd >= band.minUsd && salePriceUsd < band.maxUsd : false;
    });
    if (!inBand) return false;
  }
  if (crit.installment && !offersInstallment(c)) return false;
  return true;
}

/**
 * "Recommend something": ranks sale listings by value for an investor/buyer — projected yield first,
 * a payment plan and a near handover as tie-breakers — and returns the top picks with the reason.
 */
export function adviseRank<T extends PropertyComplex>(items: T[], limit = 6): Array<{ item: T; reasons: Array<'yield' | 'installment' | 'handover'> }> {
  const scored = items.map((item) => {
    const reasons: Array<'yield' | 'installment' | 'handover'> = [];
    let score = (item.projectedYield || 0) * 10;
    if ((item.projectedYield || 0) >= 7) reasons.push('yield');
    if (offersInstallment(item)) {
      score += 15;
      reasons.push('installment');
    }
    const stage = item.newDevelopmentSpecs?.constructionStage;
    if (stage === 'finishing' || stage === 'handover_ready') {
      score += 10;
      reasons.push('handover');
    }
    return { item, reasons, score };
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(({ item, reasons }) => ({ item, reasons }));
}
