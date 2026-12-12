import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { reconcileStripeReview } from '../server/stripeReview';

assert.match(
  process.env.FIRESTORE_EMULATOR_HOST || '',
  /^(127\.0\.0\.1|localhost):\d+$/,
  'Local Firestore emulator required',
);
const app = initializeApp({ projectId: 'demo-onestop' }, 'stripe-review-test');
const db = getFirestore(app);
after(async () => {
  await deleteApp(app);
});
const key = () => randomUUID().replaceAll('-', '');
function event(intent: string, type: string, fields: Record<string, unknown> = {}) {
  return {
    id: 'evt_' + key(),
    type,
    data: {
      object: {
        id: 'dp_' + key(),
        amount: 500,
        currency: 'usd',
        payment_intent: intent,
        ...fields,
      },
    },
  };
}
async function setup() {
  const intent = 'pi_' + key();
  const uid = 'test_' + key();
  const session = db.doc('paymentSessions/chk_' + key());
  const rows = ['escrow', 'paid', 'paid'].map(() => db.collection('invoices').doc());
  const ids = rows.map((row) => row.id).sort();
  const batch = db.batch();
  batch.create(session, {
    uid,
    status: 'paid',
    paidVia: 'stripe',
    stripePaymentIntent: intent,
    stripeInvoiceIds: ids,
    paymentMethod: 'card',
    netAmountUsd: 75,
  });
  batch.create(db.doc('stripeReceipts/' + intent), {
    sessionId: session.id,
    invoiceIds: ids,
    currency: 'usd',
    amountCents: 7500,
  });
  for (const [i, row] of rows.entries()) {
    batch.create(row, {
      id: row.id,
      userId: uid,
      paymentReference: session.id,
      settledVia: 'stripe',
      status: i ? 'paid' : 'escrow',
      amount: 25,
      platformCommission: 3,
      providerPayout: 22,
    });
    if (i) batch.create(db.doc('payouts/' + row.id), { status: i === 1 ? 'queued' : 'sent', amountUsd: 22 });
  }
  await batch.commit();
  return { session, intent, rows, ids };
}

test('dispute pauses queued payouts and all linked invoices, leaves sent payouts and financial values intact', async () => {
  const { intent, session, rows, ids } = await setup();
  const dispute = event(intent, 'charge.dispute.created');
  assert.deepEqual(
    (await Promise.all([reconcileStripeReview(db, dispute), reconcileStripeReview(db, dispute)])).sort(),
    ['duplicate', 'held_for_review'],
  );
  const review = await db.doc('stripeReviews/' + dispute.id).get();
  assert.equal(review.get('status'), 'open');
  assert.deepEqual(review.get('invoiceIds').sort(), ids);
  assert.equal((await session.get()).get('reviewRequired'), true);
  for (const [i, row] of rows.entries()) {
    const inv = await row.get();
    assert.equal(inv.get('reviewRequired'), true);
    assert.equal(inv.get('status'), i ? 'paid' : 'escrow');
    assert.equal(inv.get('amount'), 25);
    assert.equal(inv.get('platformCommission'), 3);
    assert.equal(inv.get('providerPayout'), 22);
  }
  assert.equal((await db.doc('payouts/' + rows[1].id).get()).get('status'), 'held');
  assert.equal((await db.doc('payouts/' + rows[2].id).get()).get('status'), 'sent');
  await reconcileStripeReview(db, event(intent, 'charge.dispute.closed', { status: 'won' }));
  assert.equal((await rows[0].get()).get('reviewRequired'), true);
});

test('partial external refunds preserve gross amounts and use the cumulative refunded cents from the charge', async () => {
  const { intent, rows } = await setup();
  const partial = event(intent, 'charge.refunded', { id: 'ch_' + key(), amount: 7500, amount_refunded: 250 });
  assert.equal(await reconcileStripeReview(db, partial), 'held_for_review');
  assert.equal((await db.doc('stripeReviews/' + partial.id).get()).get('amountCents'), 250);
  assert.equal((await rows[0].get()).get('status'), 'escrow');
  assert.equal((await rows[0].get()).get('amount'), 25);
});

test('out-of-order refund is queued by intent and metadata never selects an unrelated invoice', async () => {
  const { rows, session } = await setup();
  const unknown = 'pi_' + key();
  const early = event(unknown, 'refund.created', {
    id: 're_' + key(),
    metadata: { invoiceId: rows[0].id, sessionId: session.id },
  });
  assert.equal(await reconcileStripeReview(db, early), 'unmatched');
  assert.equal((await db.doc('stripeReviewIntents/' + unknown).get()).get('reviewRequired'), true);
  assert.equal((await db.doc('stripeReviews/' + early.id).get()).get('status'), 'unmatched');
  assert.equal((await rows[0].get()).get('reviewRequired'), undefined);
  assert.equal((await session.get()).get('reviewRequired'), undefined);
  assert.equal(await reconcileStripeReview(db, event(unknown, 'checkout.session.completed')), 'ignored');
});

test('locally confirmed exact refunds are reconciled, unrelated refunds of the same amount still freeze payouts', async () => {
  const { intent, rows } = await setup();
  const row = rows[0];
  const refund = event(intent, 'refund.updated', {
    id: 're_' + key(),
    status: 'succeeded',
    amount: 2500,
    metadata: { invoiceId: row.id },
  });
  await row.update({ refundStartedAt: Timestamp.now() });
  await assert.rejects(reconcileStripeReview(db, refund), /Retry after local refund/);
  assert.equal((await db.doc('stripeEvents/' + refund.id).get()).exists, false);
  await row.update({ status: 'refunded', refundMode: 'stripe', stripeRefundId: refund.data.object.id });
  assert.equal(await reconcileStripeReview(db, refund), 'refund_recorded');
  const charge = event(intent, 'charge.refunded', { id: 'ch_' + key(), amount_refunded: 2500, amount: 7500 });
  assert.equal(await reconcileStripeReview(db, charge), 'refund_recorded');
  assert.equal((await db.doc('stripeReviews/' + refund.id).get()).exists, false);
  assert.equal((await db.doc('payouts/' + rows[1].id).get()).get('status'), 'queued');
  const other = event(intent, 'refund.created', { id: 're_' + key(), amount: 2500, status: 'succeeded' });
  assert.equal(await reconcileStripeReview(db, other), 'held_for_review');
  assert.equal((await row.get()).get('status'), 'refunded');
});
