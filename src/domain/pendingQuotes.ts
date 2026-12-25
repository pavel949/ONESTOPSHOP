import type { PaymentMethodId } from '../types';
import type { BankWireDetails } from '../services/paymentRails';

export interface VerifiedCheckoutResult {
  paymentMethod: PaymentMethodId;
  paymentReference: string;
  receiptNumber: string;
  netAmountUsd: number;
  thbAmount?: number;
  discountUsd: number;
  promoCode?: string;
  invoiceStatus: 'unpaid' | 'escrow';
  checkoutUrl?: string;
  bankWireDetails?: BankWireDetails;
}

// Only the matching ledger event can release instructions for a quote.
const pendingQuotes = new Map<string, VerifiedCheckoutResult>();

export function storePendingQuote(quote: VerifiedCheckoutResult) {
  if (pendingQuotes.size >= 20) pendingQuotes.delete(pendingQuotes.keys().next().value!);
  pendingQuotes.set(quote.paymentReference, quote);
}

// Bookings whose page shows the transfer details itself, so the floating notice must not cover them.
const shownInline = new Set<string>();
export const showInstructionsInline = (sessionId: string) => { shownInline.add(sessionId); };
export const instructionsInline = (sessionId: string) => shownInline.has(sessionId);

export function takePendingQuote(sessionId: string) {
  const quote = pendingQuotes.get(sessionId);
  pendingQuotes.delete(sessionId);
  return quote;
}
