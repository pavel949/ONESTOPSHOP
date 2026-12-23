import type { BookingRecord, Invoice } from '../types';

// The offline ledger marks an unpaid invoice with cancelledAt instead of rewriting its status.
export function invoiceReportingStatus(invoice: Pick<Invoice, 'status' | 'cancelledAt'>) {
  return invoice.status === 'unpaid' && invoice.cancelledAt ? 'cancelled' : invoice.status;
}

type LedgerLine = Pick<Invoice, 'partialRefundUsd' | 'status' | 'cancelledAt' | 'amount' | 'platformCommission' | 'providerPayout' | 'payoutRetainedAt'> & {
  currency?: string;
  currencyCode?: string;
};

export const invoiceUsd = (value: number) => 'USD ' + value.toFixed(2);

function validAmount(value: number) {
  if (!Number.isFinite(value)) return false;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) && value >= 0 && Math.abs(value * 100 - cents) < 1e-6;
}

// Existing invoice documents omit the currency because the ledger stores USD only.
export function reportableInvoice(i: LedgerLine) {
  return (i.currency === undefined || i.currency === 'USD') &&
    (i.currencyCode === undefined || i.currencyCode === 'USD') &&
    ['paid','unpaid','refunded','escrow'].includes(i.status) &&
    (!i.cancelledAt || i.status === 'unpaid') &&
    [i.amount, i.providerPayout, i.platformCommission].every(validAmount) &&
    (i.partialRefundUsd===undefined || (i.status==='paid' && validAmount(i.partialRefundUsd) && i.partialRefundUsd>0 && i.partialRefundUsd<=i.amount)) &&
    Math.round(i.amount * 100) === Math.round((i.partialRefundUsd??0)*100) + Math.round(i.providerPayout * 100) + Math.round(i.platformCommission * 100);
}

export function canDownloadBookingReceipt(b: BookingRecord, i: Invoice, uid: string) {
  return Boolean(uid && b.id && i.id && !b.directOrderId && b.status !== 'cancelled' &&
    i.status === 'paid' && !i.reviewRequired && i.billingType === 'rental' &&
    i.userId === uid && b.userId === uid && i.referenceId === b.id &&
    i.payeeId && i.payeeId === b.stayOwnerId && i.paymentReference === b.paymentReference &&
    (b.currencyCode === undefined || b.currencyCode === 'USD') &&
    reportableInvoice(i) && i.amount > 0 && validAmount(b.totalAmount) &&
    Math.round(b.totalAmount * 100) === Math.round(i.amount * 100));
}

export type MonthBasis = 'dateCreated' | 'paidAtText' | 'refundedAtText';
export function invoicePeriod(i: Invoice, basis: MonthBasis) {
  if ((basis === 'paidAtText' && i.status !== 'paid') ||
      (basis === 'refundedAtText' && i.status !== 'refunded')) return '';
  const date = i[basis];
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10) === date ? date.slice(0,7) : '';
}

// Only released invoices contribute to earnings. A payable is not a bank transfer.
export function financialSummary(invoices: readonly LedgerLine[]) {
  const totals = { paid: 0, escrow: 0, unpaid: 0, refunded: 0, commission: 0, payable: 0 };
  for (const invoice of invoices) {
    if (!reportableInvoice(invoice)) continue;
    const status = invoiceReportingStatus(invoice);
    if (status === 'cancelled') continue;
    totals[status] += Math.round(invoice.amount * 100);
    if (invoice.status === 'paid') {
      const refunded=Math.round((invoice.partialRefundUsd??0)*100);
      totals.paid-=refunded;
      totals.refunded+=refunded;
      totals.commission += Math.round(invoice.platformCommission * 100);
      // Kept on the company's own listings, so nobody is owed it.
      if (!invoice.payoutRetainedAt) totals.payable += Math.round(invoice.providerPayout * 100);
    }
  }
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] /= 100;
  return totals;
}

/** Supplier share kept because the listing belongs to the company. */
export function retainedUsd(invoices: readonly LedgerLine[]) {
  return invoices.filter(i => i.status === 'paid' && i.payoutRetainedAt && reportableInvoice(i))
    .reduce((sum, i) => sum + Math.round(i.providerPayout * 100), 0) / 100;
}

// Historic commitments include completed stays, never cancelled or unconfirmed requests.
export function bookingCommitments(rows: readonly Pick<BookingRecord, 'status' | 'totalAmount' | 'directOrderId' | 'currencyCode'>[]) {
  let cents = 0, count = 0, excluded = 0;
  for (const row of rows) {
    if (row.directOrderId || !['active', 'escrow', 'completed'].includes(row.status)) continue;
    const next = cents + Math.round(row.totalAmount * 100);
    if ((row.currencyCode !== undefined && row.currencyCode !== 'USD') ||
        !validAmount(row.totalAmount) || !Number.isSafeInteger(next)) {
      excluded++;
      continue;
    }
    count++;
    cents = next;
  }
  return { count, usd: cents / 100, excluded };
}

export function needsCalendarReview(b: Pick<BookingRecord,'calendarOwnership'|'directOrderId'|'status'|'calendarDecision'>) {
  return b.calendarOwnership === 'partner_external' && !b.directOrderId && (
    (b.status === 'pending' && !b.calendarDecision) ||
    (b.calendarDecision === 'unavailable' && !['completed', 'cancelled'].includes(b.status))
  );
}

// Keep the invoice drill-down and its totals in the same scope. A disconnected
// admin listener can still contain a stale array, or an empty array after error.
export function invoiceView(invoices: Invoice[], ready: boolean, region?: string) {
  if (!ready) return null;
  const rows = region === undefined ? invoices : invoices.filter(i => i.destinationId === region);
  return {
    rows,
    totals: financialSummary(rows),
    invalid: rows.filter(i => !reportableInvoice(i)).length,
    review: rows.filter(i => i.reviewRequired && reportableInvoice(i)).length,
  };
}

export function netPaidUsd(i: Invoice) {
  return (Math.round(i.amount * 100) - Math.round((i.partialRefundUsd ?? 0) * 100)) / 100;
}
