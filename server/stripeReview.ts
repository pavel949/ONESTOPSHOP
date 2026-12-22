import { FieldValue, type Firestore } from 'firebase-admin/firestore';

const disputes = new Set([
  'charge.dispute.created',
  'charge.dispute.updated',
  'charge.dispute.closed',
  'charge.dispute.funds_withdrawn',
  'charge.dispute.funds_reinstated',
]);
const refunds = new Set(['refund.created', 'refund.updated', 'refund.failed', 'charge.refund.updated']);
const object = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const identifier = (v: unknown, pattern: RegExp) => (typeof v === 'string' && pattern.test(v) ? v : null);

/**
 * Only for signature-verified Stripe webhooks. Never infer invoice ownership from
 * event metadata. A partial refund on a bundle freezes all linked invoices until
 * the operator allocates the difference. No revenue, balance or paid status changes.
 */
export async function reconcileStripeReview(db: Firestore, event: unknown): Promise<string> {
  const input = object(event);
  const id = identifier(input.id, /^evt_[a-zA-Z0-9_-]{1,200}$/);
  const type = input.type;
  if (
    !id ||
    typeof type !== 'string' ||
    !(disputes.has(type) || refunds.has(type) || type === 'charge.refunded')
  )
    return 'ignored';
  const obj = object(object(input.data).object);
  const charge = type === 'charge.refunded';
  const intent = identifier(
    typeof obj.payment_intent === 'string' ? obj.payment_intent : object(obj.payment_intent).id,
    /^pi_[a-zA-Z0-9_]{1,200}$/,
  );
  const objectId = identifier(obj.id, /^(?:dp|ch|re)_[a-zA-Z0-9_]{1,200}$/);
  const amount = charge ? obj.amount_refunded : obj.amount;
  const amountCents =
    typeof amount === 'number' && Number.isSafeInteger(amount) && amount > 0 ? amount : null;
  const currency = identifier(obj.currency, /^[a-z]{3}$/);
  return db.runTransaction(async (tx) => {
    const marker = db.doc('stripeEvents/' + id);
    if ((await tx.get(marker)).exists) return 'duplicate';
    const receipt = intent ? (await tx.get(db.doc('stripeReceipts/' + intent))).data() : undefined;
    const sessionId = identifier(receipt?.sessionId, /^chk_[a-zA-Z0-9_]{6,60}$/);
    const session = sessionId ? await tx.get(db.doc('paymentSessions/' + sessionId)) : null;
    const linked =
      session?.get('stripePaymentIntent') === intent &&
      !!intent &&
      session?.get('paidVia') === 'stripe' &&
      session.get('status') === 'paid' &&
      !!session.get('uid');
    const allowed = new Set<string>(Array.isArray(receipt?.invoiceIds) ? receipt.invoiceIds : []);
    const invoices =
      linked && session
        ? (
            await tx.get(
              db
                .collection('invoices')
                .where('paymentReference', '==', session.id)
                .where('userId', '==', session.get('uid')),
            )
          ).docs.filter((row) => allowed.has(row.id) && row.get('settledVia') === 'stripe')
        : [];
    const payouts = invoices.length
      ? await tx.getAll(...invoices.map((row) => db.doc('payouts/' + row.id)))
      : [];
    const at = FieldValue.serverTimestamp();
    const fields = { type, intent, objectId, sessionId, amountCents, currency };
    const record = (outcome: string) => {
      tx.create(marker, { ...fields, outcome, handledAt: at });
      return outcome;
    };

    if (
      invoices.length &&
      invoices.length === allowed.size &&
      currency === 'usd' &&
      amountCents &&
      (charge || refunds.has(type))
    ) {
      // charge.refunded is cumulative. Individual refund events must match the
      // exact Stripe refund ID stored by the server, never just the invoice metadata.
      const confirmed = invoices.filter(
        (row) =>
          row.get('status') === 'refunded' &&
          row.get('refundMode') === 'stripe' &&
          identifier(row.get('stripeRefundId'), /^re_[a-zA-Z0-9_]{1,200}$/),
      );
      const cents = (value: unknown) => (typeof value === 'number' ? Math.round(value * 100) : NaN);
      const known = confirmed.reduce((sum, row) => sum + cents(row.get('amount')), 0);
      if (
        charge
          ? known === amountCents
          : type !== 'refund.failed' &&
            obj.status === 'succeeded' &&
            confirmed.some(
              (row) => row.get('stripeRefundId') === objectId && cents(row.get('amount')) === amountCents,
            )
      )
        return record('refund_recorded');

      // Stripe may deliver the webhook before our HTTP refund call returns.
      // Retry briefly without changing the invoice version under that writer.
      const waiting = invoices.some((row) => {
        const started = row.get('refundStartedAt')?.toMillis?.();
        return (
          row.get('status') === 'escrow' &&
          Number.isFinite(started) &&
          Math.abs(Date.now() - started) < 120000 &&
          (charge
            ? known + cents(row.get('amount')) === amountCents
            : type !== 'refund.failed' &&
              obj.status !== 'failed' &&
              object(obj.metadata).invoiceId === row.id &&
              cents(row.get('amount')) === amountCents &&
              (!row.get('stripeRefundId') || row.get('stripeRefundId') === objectId))
        );
      });
      if (waiting) throw new Error('Retry after local refund processing');
    }

    const hold = { reviewRequired: true, stripeReviewId: id, updatedAt: at };
    if (intent) {
      // This also serializes out-of-order disputes against initial settlement.
      tx.set(db.doc('stripeReviewIntents/' + intent), { reviewRequired: true, eventId: id, updatedAt: at });
    }
    if (linked && session) tx.update(session.ref, hold);
    for (const row of invoices) tx.update(row.ref, hold);
    for (const payout of payouts) {
      if (payout.get('status') === 'queued') tx.update(payout.ref, { ...hold, status: 'held' });
    }
    const matched = invoices.length > 0 && invoices.length === allowed.size;
    tx.create(db.doc('stripeReviews/' + id), {
      ...fields,
      id,
      status: matched ? 'open' : 'unmatched',
      invoiceIds: invoices.map((row) => row.id),
      createdAt: at,
    });
    return record(matched ? 'held_for_review' : 'unmatched');
  });
}
