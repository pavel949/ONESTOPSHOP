type Entry = {
  state: string;
  payoutBlocked?: boolean;
  id: string;
  order: string;
  session: string;
  payee: string;
  receiptRef?: string;
  refundRef?: string;
  recoveryRef?: string;
  disbursementId?: string;
};

export function workQueue(row: Pick<Entry, 'state' | 'payoutBlocked'>) {
  if (row.payoutBlocked || ['review', 'disputed'].includes(row.state)) return 'review';
  if (row.state === 'waiting') return 'collect';
  if (row.state === 'held') return 'held';
  if (row.state === 'queued') return 'pay';
  return 'archive';
}

export function matchesEntry(row: Entry, label: string, query: string) {
  const key = query.trim().toLowerCase();
  return !key || [row.id, row.order, row.session, row.payee, label, row.receiptRef,
    row.refundRef, row.recoveryRef, row.disbursementId]
    .some(value => String(value ?? '').toLowerCase().includes(key));
}
