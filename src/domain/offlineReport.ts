import type { OfflineRow } from '../../server/offline';

// Each flow uses the time of its own event in UTC. Balances are current, never period flows.
export function offlineSummary(rows: OfflineRow[], month = '') {
  const inPeriod = (at: string) => at && at.startsWith(month);
  const out = { cash: 0, bank: 0, refunds: 0, gmv: 0, earned: 0, sent: 0, held: 0, due: 0, review: 0 };
  for (const r of rows) {
    if (r.state === 'review') {
      out.review++;
      continue;
    }
    if (inPeriod(r.received)) out[r.rail === 'bank_wire' ? 'bank' : 'cash'] += r.amount;
    if (inPeriod(r.returned)) {
      out.refunds += r.refundAmount ?? r.amount;
      if (r.refundAmount !== undefined && r.originalFee !== undefined) {
        out.gmv -= r.refundAmount;
        out.earned -= r.originalFee - r.fee;
      }
    }
    if (inPeriod(r.released)) {
      out.gmv += r.amount;
      out.earned += r.originalFee ?? r.fee;
    }
    if (inPeriod(r.sent)) out.sent += r.net + (r.recoveryAmount ?? 0);
    if (inPeriod(r.returned)) out.sent -= r.recoveryAmount ?? 0;
    if (r.state === 'held' || r.state === 'disputed') out.held += r.amount;
    if (r.state === 'queued') out.due += r.net;
  }
  return out;
}

export function offlineCsv(rows: OfflineRow[]) {
  const fields = [
    'id',
    'order',
    'session',
    'payee',
    'rail',
    'state',
    'amount',
    'refundAmount',
    'payoutBlocked',
    'fee',
    'net',
    'received',
    'released',
    'returned',
    'sent',
    'receiptRef',
    'refundRef',
    'recoveryRef',
    'recoveryAmount',
    'disbursementId',
  ] as const;
  const quote = (v: string) => '"' + v.replace(/^[\s]*[=+@-]/, (m) => "'" + m).replaceAll('"', '""') + '"';
  const header = fields
    .map((k) => (['amount', 'fee', 'net', 'refundAmount', 'recoveryAmount'].includes(k) ? k + '_usd' : k))
    .join(',');
  return [
    header,
    ...rows.map((r) =>
      fields
        .map((k) =>
          quote(
            ['amount', 'fee', 'net', 'refundAmount', 'recoveryAmount'].includes(k)
              ? typeof r[k] === 'number' && (r[k] as number) >= 0
                ? ((r[k] as number) / 100).toFixed(2)
                : ''
              : String(r[k] ?? ''),
          ),
        )
        .join(','),
    ),
  ].join('\r\n');
}
