import type { Journey } from '../../server/journey';
import type { Results } from './businessResults';
export function channelResult(r: Journey, data: Results) {
  const matches = data.report.rows.filter(
    (x) => x.orderSource === r.source && x.orderId === r.id,
  );
  const x = matches[0];
  if (matches.length !== 1 || x.review) return null;
  const costs = data.costs
    .filter(
      (c) =>
        c.source === r.source &&
        c.refId === r.id &&
        ['approved', 'paid'].includes(c.state),
    )
    .reduce((s, c) => s + c.amountCents, 0);
  const fee = Math.round(x.feeUsd * 100);
  const earned =
    x.source === 'direct'
      ? x.state === 'approved'
      : x.source === 'sale'
        ? x.state === 'received'
        : ['queued', 'sent', 'closed'].includes(x.state);
  const base = r.basis === 'gross' ? Math.round(x.grossUsd * 100) : fee;
  const share =
    !earned || r.basis === 'none'
      ? 0
      : r.basis === 'flat'
        ? r.amount
        : Number((BigInt(base) * BigInt(r.amount) + 5000n) / 10000n);
  return {
    earned,
    fee,
    share,
    costs,
    net: fee - costs - share,
    received: Math.round((x.receivedUsd - x.refundedUsd) * 100),
    due: Math.round(x.dueUsd * 100),
    state: x.state,
  };
}
