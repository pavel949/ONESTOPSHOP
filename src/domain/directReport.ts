import type { DirectOrder } from './direct';

export const cents = (x: number) => Math.round(x * 100);
export const balance = (r: DirectOrder) =>
  r.status === 'approved' ? cents(r.commissionUsd) - cents(r.collectedUsd) : 0;
export const overdue = (r: DirectOrder, now = Date.now()) =>
  balance(r) > 0 && !!r.dueAt && Date.parse(r.dueAt) < now;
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
const reference = (value: unknown) =>
  typeof value === 'string' ? value.trim().replace(/ +/g, ' ').toUpperCase() : '';

export function reconciles(r: DirectOrder) {
  if (
    !r.id ||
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
    Date.parse(r.dueAt) < Date.parse(r.approvedAt)
  )
    return false;
  if (
    r.claim &&
    (!reference(r.claim.reference) ||
      !good(r.claim.amountUsd) ||
      r.claim.amountUsd === 0 ||
      cents(r.claim.amountUsd) > balance(r))
  )
    return false;
  return (
    r.payments.every(
      (p) =>
        p &&
        reference(p.reference) &&
        good(p.amountUsd) &&
        p.amountUsd > 0 &&
        instant(p.at) &&
        Date.parse(p.at) >= Date.parse(r.approvedAt!),
    ) &&
    new Set(r.payments.map((p) => reference(p.reference))).size === r.payments.length &&
    r.payments.reduce((n, p) => n + cents(p.amountUsd), 0) === cents(r.collectedUsd)
  );
}

// Collection references are unique across all suppliers (server/direct.ts).
// Exclude every conflicting entry, regardless of the order in which rows arrived.
function reviews(rows: DirectOrder[]) {
  const excluded = new Set<DirectOrder>();
  const seen = new Map<string, DirectOrder>();
  function register(key: string, row: DirectOrder) {
    const prior = seen.get(key);
    if (prior) {
      excluded.add(prior);
      excluded.add(row);
    } else seen.set(key, row);
  }
  for (const row of rows) {
    register('id:' + row.id, row);
    if (!reconciles(row)) excluded.add(row);
    if (Array.isArray(row.payments)) {
      for (const p of row.payments) {
        const ref = reference(p?.reference);
        if (ref) register('receipt:' + ref, row);
      }
    }
  }
  return excluded;
}
export function directTotals(rows: DirectOrder[], month = '', now = Date.now()) {
  const out = {
    volume: 0,
    earned: 0,
    collected: 0,
    returned: 0,
    outstanding: 0,
    late: 0,
    checking: 0,
    excluded: 0,
  };
  const excluded = reviews(rows);
  for (const r of rows) {
    if (excluded.has(r)) {
      out.excluded++;
      continue;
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
export function directCsv(rows: DirectOrder[]) {
  const lines = [
    'order_id,supplier_id,event,utc,status,order_usd,accrued_usd,receipt_usd,reference,balance_usd,due_utc',
  ];
  const quote = (x: unknown) =>
    '"' +
    String(x ?? '')
      .replace(/^\s*[=+@-]/, (m) => "'" + m)
      .replaceAll('"', '""') +
    '"';
  const excluded = reviews(rows);
  for (const r of rows) {
    const add = (...fields: unknown[]) => lines.push([r.id, r.supplierId, ...fields].map(quote).join(','));
    if (excluded.has(r)) {
      add('review', '', r.status, '', '', '', '', '', '');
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
    );
    for (const p of r.payments)
      add('receipt', utc(p.at), r.status, '', '', p.amountUsd.toFixed(2), p.reference, '', '');
  }
  return lines.join('\r\n');
}
