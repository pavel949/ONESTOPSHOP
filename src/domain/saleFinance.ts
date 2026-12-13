export interface SaleFinanceRow {
  dealId: string;
  projectId: string;
  projectTitle: string;
  dealMode: string;
  agreedPriceUsd: number;
  rateBps: number;
  commissionUsd: number;
  status: 'received' | 'reversed';
  reference: string;
  receivedAt: string;
  reversalReference?: string;
  reversedAt?: string;
  needsReview: boolean;
}

export interface SaleFinanceReport {
  rows: SaleFinanceRow[];
  receivedUsd: number;
  reversedUsd: number;
  netUsd: number;
  reviewCount: number;
}

/** Explicit contract rate only. Round half up once, in cents, with no floating-point products. */
export function saleCommissionUsd(price: number, rateBps: number): number {
  const cents = Math.round(price * 100);
  if (
    !Number.isSafeInteger(cents) ||
    cents <= 0 ||
    price !== cents / 100 ||
    !Number.isInteger(rateBps) ||
    rateBps < 1 ||
    rateBps > 10000
  )
    return 0;
  return Number((BigInt(cents) * BigInt(rateBps) + 5000n) / 10000n) / 100;
}
