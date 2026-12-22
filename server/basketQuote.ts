import type {DocumentSnapshot, QueryDocumentSnapshot} from 'firebase-admin/firestore';

export const quoteLifetimeMs = 15 * 60_000;

// A cashier or webhook can confirm later. Use the immutable Firestore write time,
// not client fields or the time an operator processes the receipt.
export function basketInWindow(session: DocumentSnapshot, lines: QueryDocumentSnapshot[]) {
  if (lines.length < 2) return true;
  const start = session.createTime?.toMillis();
  if (start == null) return false;
  const expiry = session.get('expiresAt');
  const end = expiry === undefined ? start + quoteLifetimeMs : expiry?.toMillis?.();
  return Number.isFinite(end) && lines.every(line => {
    const recorded = line.createTime.toMillis();
    return recorded >= start && recorded < end;
  });
}
