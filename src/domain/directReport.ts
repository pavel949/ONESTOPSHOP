import {commissionUsd} from './commissionMoney';
import { paymentReference } from './paymentReference';
import type { DirectOrder } from './direct';

export const cents = (x: number) => Math.round(x * 100);
export const balance = (r: DirectOrder) =>
  r.status === 'approved' ? cents(r.commissionUsd) - cents(r.collectedUsd) : 0;
export const overdue = (r: DirectOrder, now = Date.now()) =>
  balance(r) > 0 && !!r.dueAt && Date.parse(r.dueAt) <= now;
const good = (x: number) =>
  typeof x === 'number' && Number.isSafeInteger(cents(x)) && x >= 0 && x === cents(x) / 100;
const statuses = new Set([
  'requested',
  'accepted',
  'received',
  'completed',
  'approved',
  'cancelled',
  'refunded',
]);
function instant(value?: string): value is string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(value)
  )
    return false;
  // Date.parse alone silently rolls 30 February into March.
  const date = value.slice(0, 10);
  return Number.isFinite(Date.parse(value)) && new Date(date).toISOString().startsWith(date);
}
const utc = (value?: string) => (instant(value) ? new Date(value).toISOString() : '');
// server/direct.ts validates the normalized text, then removes spaces for its uniqueness key.
export function directReference(value: unknown) {
  return paymentReference(value).replaceAll(' ', '');
}

// Supplier-held customer funds never form part of turnover or the commission base.
// The receipt includes the deposit, while a later full refund includes it only once.
function depositReconciles(r: DirectOrder): boolean {
  const deposit = r.depositUsd === undefined ? 0 : r.depositUsd;
  const retained = r.retainedCents ?? 0;
  const proposal = r.deduction;
  if (proposal !== undefined) {
    if (!proposal || r.rentalKind !== 'vehicle' || !instant(r.dropoff?.signedAt) || !instant(r.pickup?.signedAt) ||
      !instant(r.depositReceivedAt) || !instant(proposal.proposedAt) || Date.parse(proposal.proposedAt) < Date.parse(r.dropoff!.signedAt!) ||
      !Number.isSafeInteger(proposal.cents) || proposal.cents <= 0 || proposal.cents >= cents(deposit) ||
      (proposal.acceptedAt && proposal.declinedAt)) return false;
    const decision = proposal.acceptedAt ?? proposal.declinedAt;
    if (decision !== undefined && (!instant(decision) || Date.parse(decision)<Date.parse(proposal.proposedAt))) return false;
    if (r.depositReturnedAt && (!instant(decision) || Date.parse(decision)>Date.parse(r.depositReturnedAt) ||
      (proposal.acceptedAt ? proposal.cents : 0)!==retained)) return false;
  }
  if (r.retainedCents !== undefined && (!r.depositReturnedAt || !proposal?.acceptedAt || !retained)) return false;
  if (r.retainedRefundReference !== undefined && (!retained || r.status!=='refunded')) return false;
  const hasEvents = [r.depositAgreedAt, r.depositReceivedAt, r.depositReturnedAt,
    r.depositReturnReference].some(value => value !== undefined);
  if (!Number.isSafeInteger(deposit) || deposit < 0 || deposit > 1_000_000) return false;
  if (r.rental !== true)
    return !deposit && !hasEvents && r.receivedTotalUsd === undefined && r.refundedTotalUsd === undefined;
  if (!good(r.amountUsd) || (!deposit && hasEvents)) return false;
  if (r.depositAgreedAt !== undefined &&
      (!instant(r.depositAgreedAt) || !instant(r.createdAt) || Date.parse(r.depositAgreedAt) < Date.parse(r.createdAt)))
    return false;
  if (r.status === 'requested' && deposit) return false;
  if (['requested', 'accepted', 'cancelled'].includes(r.status))
    return [r.receivedAt, r.receivedTotalUsd, r.refundedTotalUsd, r.refundedAt,
      r.depositReceivedAt, r.depositReturnedAt, r.depositReturnReference].every(value => value === undefined);

  const gross = cents(r.amountUsd) + cents(deposit);
  if (!instant(r.receivedAt) || !good(r.receivedTotalUsd!) || cents(r.receivedTotalUsd!) !== gross)
    return false;
  const refund = r.status === 'refunded';
  if (refund) {
    if (!instant(r.refundedAt) || !good(r.refundedTotalUsd!)) return false;
  } else if (r.refundedAt !== undefined || r.refundedTotalUsd !== undefined) return false;
  if (!deposit) return !refund || cents(r.refundedTotalUsd!) === gross;
  if (!instant(r.depositAgreedAt) || !instant(r.depositReceivedAt) ||
      Date.parse(r.depositAgreedAt) > Date.parse(r.depositReceivedAt) ||
      Date.parse(r.depositReceivedAt) !== Date.parse(r.receivedAt)) return false;
  if (r.depositReturnedAt === undefined)
    return !refund && r.status !== 'approved' && r.depositReturnReference === undefined;
  if (!instant(r.depositReturnedAt) || Date.parse(r.depositReturnedAt) < Date.parse(r.depositReceivedAt)) return false;
  const returned = Date.parse(r.depositReturnedAt);
  if (r.status === 'approved' && (!instant(r.approvedAt) || returned > Date.parse(r.approvedAt))) return false;
  if (refund) {
    if (returned > Date.parse(r.refundedAt!)) return false;
    if (retained && (!directReference(r.retainedRefundReference) ||
        directReference(r.retainedRefundReference)===directReference(r.depositReturnReference))) return false;
    if (cents(r.refundedTotalUsd!) === gross)
      return returned === Date.parse(r.refundedAt!) &&
        (r.depositReturnReference === undefined || !!directReference(r.depositReturnReference));
    if (cents(r.refundedTotalUsd!) !== cents(r.amountUsd) + retained) return false;
  }
  return !!directReference(r.depositReturnReference);
}

export function reconciles(r: DirectOrder & { commissionRatePct?: number }) {
  if (
    !r.id ||
    !depositReconciles(r) ||
    !statuses.has(r.status) ||
    !instant(r.createdAt) ||
    !good(r.amountUsd) ||
    !good(r.commissionUsd) ||
    !good(r.collectedUsd) ||
    r.collectedUsd > r.commissionUsd ||
    r.commissionUsd > r.amountUsd ||
    !Array.isArray(r.payments)
  )
    return false;
  // Compare against the snapshot saved on creation. Legacy rows may lack a rate or term.
  // Historical contracts keep their original rounding.
  const rate = r.commissionRatePct;
  if (rate !== undefined && (!Number.isFinite(rate) || rate < 0 || rate > 50 ||
      commissionUsd(r.amountUsd,rate,r.commissionPrecision) !== r.commissionUsd)) return false;
  if (['requested', 'accepted', 'cancelled'].includes(r.status) && r.receivedAt !== undefined) return false;
  if (
    ['received', 'completed', 'approved', 'refunded'].includes(r.status) &&
    (!instant(r.receivedAt) || Date.parse(r.receivedAt) < Date.parse(r.createdAt))
  )
    return false;
  if (
    r.status === 'refunded' &&
    (!instant(r.refundedAt) || Date.parse(r.refundedAt) < Date.parse(r.receivedAt!))
  )
    return false;
  if (r.status !== 'approved') return !r.payments.length && !r.collectedUsd && !r.claim;
  if (
    !instant(r.approvedAt) ||
    !instant(r.dueAt) ||
    r.dispute ||
    r.refundedAt ||
    Date.parse(r.approvedAt) < Date.parse(r.receivedAt!) ||
    Date.parse(r.dueAt) < Date.parse(r.approvedAt) ||
    (r.termDays !== undefined && (!Number.isInteger(r.termDays) || r.termDays < 1 || r.termDays > 365 ||
      Date.parse(r.dueAt) - Date.parse(r.approvedAt) !== r.termDays * 86400000))
  )
    return false;
  if (
    r.claim &&
    (!directReference(r.claim.reference) ||
      !good(r.claim.amountUsd) ||
      r.claim.amountUsd === 0 ||
      cents(r.claim.amountUsd) > balance(r) ||
      r.payments.some(p => directReference(p?.reference) === directReference(r.claim?.reference)))
  )
    return false;
  return (
    r.payments.every(
      (p) =>
        p &&
        directReference(p.reference) &&
        good(p.amountUsd) &&
        p.amountUsd > 0 &&
        instant(p.at) &&
        Date.parse(p.at) >= Date.parse(r.approvedAt!),
    ) &&
    new Set(r.payments.map((p) => directReference(p.reference))).size === r.payments.length &&
    r.payments.reduce((n, p) => n + cents(p.amountUsd), 0) === cents(r.collectedUsd)
  );
}

// Collection references are unique across all suppliers (server/direct.ts).
// Exclude every conflicting entry, regardless of the order in which rows arrived.
export function directReviews(rows: DirectOrder[]) {
  const deposits = new Set<DirectOrder>();
  const excluded = new Set<DirectOrder>();
  const seen = new Map<string, DirectOrder>();
  function register(key: string, row: DirectOrder) {
    const prior = seen.get(key);
    if (prior) {
      excluded.add(prior);
      excluded.add(row);
      if (key.startsWith('deposit:')) {
        deposits.add(prior);
        deposits.add(row);
      }
    } else seen.set(key, row);
  }
  for (const row of rows) {
    register('id:' + row.id, row);
    if (!reconciles(row)) {
      excluded.add(row);
      if (!depositReconciles(row)) deposits.add(row);
    }
    // Supplier references are unique within a supplier, unlike platform receipts.
    const returned = directReference(row.depositReturnReference);
    const restoration=directReference(row.retainedRefundReference);
    if(restoration) register('deposit:' + JSON.stringify([row.supplierId,restoration]),row);
    if (returned) register('deposit:' + JSON.stringify([row.supplierId, returned]), row);
    if (Array.isArray(row.payments)) {
      for (const p of row.payments) {
        const ref = directReference(p?.reference);
        if (ref) register('receipt:' + ref, row);
      }
    }
  }
  return { excluded, deposits };
}
// A filtered view must reuse the review of the full snapshot, by row identity.
export function directTotals(rows: DirectOrder[], month = '', now = Date.now(), review = directReviews(rows)) {
  const out = {
    volume: 0,
    earned: 0,
    collected: 0,
    returned: 0,
    outstanding: 0,
    late: 0,
    checking: 0,
    excluded: 0,
    depositHeld: 0,
    depositReceived: 0,
    depositReturned: 0,
    depositRetained: 0,
    depositMismatches: 0,
  };
  const { excluded, deposits } = review;
  for (const r of rows) {
    if (excluded.has(r)) {
      out.excluded++;
      if (deposits.has(r)) out.depositMismatches++;
      continue;
    }
    if (r.depositReceivedAt) {
      const amount = cents(r.depositUsd!);
      if (utc(r.depositReceivedAt).startsWith(month)) out.depositReceived += amount;
      if (!r.depositReturnedAt) out.depositHeld += amount;
      else {
        const retained = r.retainedCents ?? 0;
        if (utc(r.depositReturnedAt).startsWith(month)) {
          out.depositReturned += amount-retained;
          out.depositRetained += retained;
        }
        if (retained && r.status==='refunded' && utc(r.refundedAt).startsWith(month)) {
          out.depositReturned += retained;
          out.depositRetained -= retained;
        }
      }
    }
    if (r.status === 'refunded' && utc(r.refundedAt).startsWith(month)) out.returned += cents(r.amountUsd);
    if (r.status !== 'approved') continue;
    if (utc(r.approvedAt).startsWith(month)) {
      out.volume += cents(r.amountUsd);
      out.earned += cents(r.commissionUsd);
    }
    for (const p of r.payments) if (utc(p.at).startsWith(month)) out.collected += cents(p.amountUsd);
    out.outstanding += balance(r);
    if (overdue(r, now)) out.late += balance(r);
    if (r.claim) out.checking += cents(r.claim.amountUsd);
  }
  return out;
}
export function directCsv(rows: DirectOrder[], review = directReviews(rows)) {
  const lines = [
    'order_id,supplier_id,event,utc,status,order_usd,accrued_usd,receipt_usd,reference,balance_usd,due_utc,deposit_received_usd,deposit_returned_usd,deposit_held_usd,deposit_retained_usd,deposit_mismatch',
  ];
  const quote = (x: unknown) =>
    '"' +
    String(x ?? '')
      .replace(/^\s*[=+@-]/, (m) => "'" + m)
      .replaceAll('"', '""') +
    '"';
  const { excluded, deposits } = review;
  for (const r of rows) {
    const add = (...fields: unknown[]) => {
      const cells = [r.id, r.supplierId, ...fields];
      while (cells.length < 16) cells.push('');
      // Emit an actual signed number only in the server-derived retention column.
      lines.push(cells.map((v,i)=>i===14 && typeof v==='number' && Number.isFinite(v)
        ? '"'+v.toFixed(2)+'"' : quote(v)).join(','));
    };
    if (excluded.has(r)) {
      add('review', '', r.status, '', '', '', '', '', '', '', '', '', '', deposits.has(r) ? '1' : '');
      continue;
    }
    add(
      'order',
      utc(r.status === 'refunded' ? r.refundedAt : r.status === 'approved' ? r.approvedAt : r.createdAt),
      r.status,
      r.amountUsd.toFixed(2),
      r.status === 'approved' ? r.commissionUsd.toFixed(2) : '',
      '',
      '',
      (balance(r) / 100).toFixed(2),
      utc(r.dueAt),
      '', '',
      r.depositReceivedAt ? (r.depositReturnedAt ? '0.00' : r.depositUsd!.toFixed(2)) : '',
    );
    if (r.depositReceivedAt)
      add('deposit_received', utc(r.depositReceivedAt), r.status, '', '', '', '', '', '', r.depositUsd!.toFixed(2));
    if (r.depositReturnedAt)
      add('deposit_returned', utc(r.depositReturnedAt), r.status, '', '', '', r.depositReturnReference,
        '', '', '', ((cents(r.depositUsd!)-(r.retainedCents ?? 0))/100).toFixed(2), '',
        r.retainedCents ? (r.retainedCents/100).toFixed(2) : '');
    if (r.retainedCents && r.status==='refunded')
      add('retention_reversed',utc(r.refundedAt),r.status,'','','',r.retainedRefundReference,'','','',
        (r.retainedCents/100).toFixed(2),'',-r.retainedCents/100);
    for (const p of r.payments)
      add('receipt', utc(p.at), r.status, '', '', p.amountUsd.toFixed(2), p.reference, '', '');
  }
  return lines.join('\r\n');
}
