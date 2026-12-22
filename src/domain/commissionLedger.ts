import type { BookingRecord, Invoice } from '../types';
import { financialSummary, invoicePeriod, reportableInvoice, type MonthBasis } from './financialSummary';

function timestampMs(stamp?: { toMillis(): number }) {
  const ms = typeof stamp?.toMillis === 'function' ? stamp.toMillis() : NaN;
  return Number.isFinite(ms) && ms > 0 && ms < Date.UTC(10000, 0) ? ms : null;
}

// A payout adjustment leaves the invoice paid. Its credit has a separate UTC date.
export function commissionLedger(invoices: Invoice[], basis: MonthBasis, month: string) {
  const months = new Set<string>();
  const rows: { invoice: Invoice; date: string; refund: number }[] = [];
  let invalid = 0;
  let undated = 0;
  for (const invoice of invoices) {
    if (!reportableInvoice(invoice)) {
      invalid++;
      continue;
    }
    const refund = invoice.status === 'refunded' ? invoice.amount : invoice.partialRefundUsd ?? 0;
    if (basis === 'refundedAtText' && invoice.status !== 'refunded' && !refund) continue;
    if (basis === 'paidAtText' && invoice.status !== 'paid') continue;

    let date = invoicePeriod(invoice, basis) ? invoice[basis]! : '';
    if (basis === 'refundedAtText' && invoice.status === 'paid') {
      const ms = timestampMs(invoice.partialRefundAt);
      date = ms === null ? '' : new Date(ms).toISOString().slice(0, 10);
    }
    if (date) months.add(date.slice(0, 7));
    else undated++;
    if (month && date.slice(0, 7) !== month) continue;
    rows.push({ invoice, date, refund });
  }

  const totals = financialSummary(rows.map(r => r.invoice));
  // Show only refund movements for this event, never recognize the original
  // payout or commission a second time in the month of a later credit.
  return {
    rows, months: [...months].sort().reverse(), invalid, undated,
    totals: basis === 'refundedAtText' ? null : totals,
    refunded: totals.refunded,
  };
}

export function calendarResponse(
  booking: Pick<BookingRecord, 'createdAt' | 'partnerConfirmationSlaHours' | 'calendarDecision'>,
  defaultHours: number | undefined,
  now: number,
) {
  const hours = [booking.partnerConfirmationSlaHours, defaultHours]
    .find(h => Number.isFinite(h) && h > 0) ?? 4;
  const created = timestampMs(booking.createdAt);
  // IDs may be UUIDs or bundle hashes. An unknown start needs manual review.
  const elapsed = created === null || created > now ? null : now - created;
  return {
    hours,
    ageHours: elapsed === null ? null : Math.floor(elapsed / 3_600_000),
    overdue: !booking.calendarDecision && elapsed !== null && elapsed >= hours * 3_600_000,
  };
}
