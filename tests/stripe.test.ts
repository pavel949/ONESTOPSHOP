import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { reconcileStripe } from '../server/stripe';

assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(127\.0\.0\.1|localhost):\d+$/, 'Local Firestore emulator required');
const app = initializeApp({ projectId: 'demo-onestop' }, 'stripe-audit');
const db = getFirestore(app);
after(async () => { await deleteApp(app); });

async function setup() {
  const key = randomUUID().replaceAll('-', '');
  const sessionId = 'chk_' + key;
  const uid = 'u_' + key;
  const invoice = db.doc('invoices/inv_' + key);
  const order = db.doc('serviceTickets/job_' + key);
  const session = db.doc('paymentSessions/' + sessionId);
  const batch = db.batch();
  batch.create(session, { uid, status: 'open', paymentMethod: 'card', netAmountUsd: 25,
    stripeSessionId: 'cs_' + key, stripeInvoiceIds: [invoice.id] });
  batch.create(order, { userId: uid, paymentReference: sessionId, status: 'pending' });
  batch.create(invoice, { userId: uid, paymentReference: sessionId, amount: 25, id: invoice.id,
    referenceId: order.id, billingType: 'service', status: 'unpaid' });
  await batch.commit();
  const event = { id: 'evt_' + key, type: 'checkout.session.completed', data: { object: {
    id: 'cs_' + key, metadata: { uid, sessionId }, payment_status: 'paid', amount_total: 2500,
    currency: 'usd', payment_intent: 'pi_' + key,
  } } };
  return { session, invoice, order, event };
}

test('parallel event IDs cannot credit a checkout twice or cancel paid work', async () => {
  const { event, session, order } = await setup();
  const other = { ...event, id: event.id + 'b' };
  const results = await Promise.all([reconcileStripe(db, event), reconcileStripe(db, other)]);
  assert.deepEqual(results.sort(), ['duplicate', 'escrow']);
  assert.equal(await reconcileStripe(db, event), 'duplicate');
  assert.equal(await reconcileStripe(db, { ...event, type: 'checkout.session.expired', id: event.id + 'c' }), 'nothing_to_release');
  assert.equal((await order.get()).get('status'), 'pending');
  assert.equal((await session.get()).get('status'), 'paid');
  const another = await setup();
  another.event.data.object.payment_intent = event.data.object.payment_intent;
  assert.equal(await reconcileStripe(db, another.event), 'intent_conflict');
  assert.equal((await another.invoice.get()).get('status'), 'unpaid');
});

test('equal invoice and payment amounts cannot override the original quote', async () => {
  const { session, invoice, event } = await setup();
  await session.update({ netAmountUsd: 26 });
  assert.equal(await reconcileStripe(db, event), 'amount_mismatch');
  assert.equal((await invoice.get()).get('reviewRequired'), true);
  assert.equal((await session.get()).get('status'), 'open');
});

test('foreign checkout, replaced invoice and cancelled order do not settle', async () => {
  const { event, invoice, session } = await setup();
  event.data.object.id += 'wrong';
  assert.equal(await reconcileStripe(db, event), 'session_mismatch');
  event.data.object.id = (await session.get()).get('stripeSessionId');
  await session.update({ stripeInvoiceIds: ['different'] });
  assert.equal(await reconcileStripe(db, { ...event, id: event.id + 'b' }), 'invoice_mismatch');
  assert.equal((await invoice.get()).get('status'), 'unpaid');
  const next = await setup();
  await next.order.update({ status: 'cancelled' });
  assert.equal(await reconcileStripe(db, next.event), 'order_mismatch');
});

test('expiration and late payment cannot silently reopen a cancelled job', async () => {
  const { event, invoice, order } = await setup();
  assert.equal(await reconcileStripe(db, { ...event, type: 'checkout.session.expired', id: event.id + 'x' }), 'released');
  assert.equal(await reconcileStripe(db, event), 'status_mismatch');
  assert.equal((await invoice.get()).get('status'), 'unpaid');
  assert.equal((await order.get()).get('status'), 'cancelled');
});
