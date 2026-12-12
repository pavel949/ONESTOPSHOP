import type { DirectOrder } from './direct';

export const cents = (x: number) => Math.round(x * 100);
export const balance = (r: DirectOrder) =>
  r.status === 'approved' ? cents(r.commissionUsd) - cents(r.collectedUsd) : 0;
export const overdue = (r: DirectOrder, now = Date.now()) =>
  balance(r) > 0 && !!r.dueAt && Date.parse(r.dueAt) < now;
const good = (x: number) => Number.isSafeInteger(cents(x)) && x >= 0 && x === cents(x) / 100;
export function reconciles(r: DirectOrder) {
  if (
    !good(r.amountUsd) ||
    !good(r.commissionUsd) ||
    !good(r.collectedUsd) ||
    r.collectedUsd > r.commissionUsd ||
    r.commissionUsd > r.amountUsd ||
    !Array.isArray(r.payments)
  )
    return false;
  if (r.status !== 'approved') return !r.payments.length && !r.collectedUsd && !r.claim;
  if (!r.approvedAt || !r.dueAt || !r.receivedAt || !Number.isFinite(Date.parse(r.dueAt)) || r.dispute)
    return false;
  if (r.claim && (!good(r.claim.amountUsd) || cents(r.claim.amountUsd) > balance(r))) return false;
  return (
    r.payments.every((p) => good(p.amountUsd) && p.amountUsd > 0 && Number.isFinite(Date.parse(p.at))) &&
    new Set(r.payments.map((p) => p.reference)).size === r.payments.length &&
    r.payments.reduce((n, p) => n + cents(p.amountUsd), 0) === cents(r.collectedUsd)
  );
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
  for (const r of rows) {
    if (!reconciles(r)) {
      out.excluded++;
      continue;
    }
    if (r.status === 'refunded' && r.refundedAt?.startsWith(month)) out.returned += cents(r.amountUsd);
    if (r.status !== 'approved') continue;
    if (r.approvedAt!.startsWith(month)) {
      out.volume += cents(r.amountUsd);
      out.earned += cents(r.commissionUsd);
    }
    for (const p of r.payments) if (p.at.startsWith(month)) out.collected += cents(p.amountUsd);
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
  for (const r of rows) {
    const add = (...fields: unknown[]) => lines.push([r.id, r.supplierId, ...fields].map(quote).join(','));
    if (!reconciles(r)) {
      add('review', '', r.status, '', '', '', '', '', '');
      continue;
    }
    add(
      'order',
      r.approvedAt ?? r.refundedAt ?? r.createdAt,
      r.status,
      r.amountUsd.toFixed(2),
      r.status === 'approved' ? r.commissionUsd.toFixed(2) : '',
      '',
      '',
      (balance(r) / 100).toFixed(2),
      r.dueAt,
    );
    for (const p of r.payments)
      add('receipt', p.at, r.status, '', '', p.amountUsd.toFixed(2), p.reference, '', '');
  }
  return lines.join('\r\n');
}
