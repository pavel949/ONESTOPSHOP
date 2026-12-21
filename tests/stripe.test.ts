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
  // Canonical browser shapes: the invoice is bound to a pending order and one approved listing.
  batch.create(db.doc('serviceProviders/'+key),{id:key,ownerId:'owner_'+key,destinationId:'phuket',approvalStatus:'approved',priceAmount:25});
  batch.create(order, { id: order.id, providerId:key,providerOwnerId:'owner_'+key,destinationId:'phuket',providerName:'Care',category:'cleaning',
    price:25,quantity:1,dateScheduled:'2027-01-01',userId: uid, paymentMethod:'card', paymentReference: sessionId, status: 'pending' });
  batch.create(invoice, { userId: uid, payeeId:'owner_'+key, destinationId:'phuket', platformCommission:3, providerPayout:22,
    verticalKey:'local_service', paymentMethod:'card', paymentReference: sessionId, amount: 25, id: invoice.id,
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
  const expired = { ...event, type: 'checkout.session.expired', id: event.id + 'x',
    data: { object: { ...event.data.object, payment_status: 'unpaid' } } };
  assert.equal(await reconcileStripe(db, expired), 'released');
  assert.equal(await reconcileStripe(db, event), 'status_mismatch');
  assert.equal((await invoice.get()).get('status'), 'unpaid');
  assert.equal((await order.get()).get('status'), 'cancelled');
});

function asyncEvent(event: Awaited<ReturnType<typeof setup>>['event'], stage: 'pending' | 'failed' | 'succeeded') {
  return {
    id: event.id + '_' + stage,
    type: stage === 'pending' ? 'checkout.session.completed' : 'checkout.session.async_payment_' + stage,
    data: { object: { ...event.data.object, payment_status: stage === 'succeeded' ? 'paid' : 'unpaid' } },
  };
}

test('delayed failure cancels unpaid reservations and releases locks exactly once', async () => {
  const { event, session, invoice, order } = await setup();
  const booking = db.doc('bookings/' + order.id);
  const lock = db.doc('inventoryLocks/' + order.id);
  await booking.create((await order.get()).data()!);
  await invoice.update({ billingType: 'rental' });
  await lock.create({ bookingId: booking.id });
  const pending = asyncEvent(event, 'pending');
  const failure = asyncEvent(event, 'failed');
  assert.equal(await reconcileStripe(db, pending), 'awaiting_payment');
  assert.equal((await lock.get()).exists, true);
  const retry = { ...failure, id: failure.id + 'retry' };
  const outcomes = await Promise.all([reconcileStripe(db, failure), reconcileStripe(db, retry)]);
  assert.deepEqual(outcomes.sort(), ['duplicate', 'failed']);
  assert.equal((await session.get()).get('status'), 'failed');
  assert.equal((await invoice.get()).get('status'), 'unpaid');
  assert.ok((await invoice.get()).get('cancelledAt'));
  assert.equal((await booking.get()).get('status'), 'cancelled');
  assert.equal((await lock.get()).exists, false);
  assert.equal(await reconcileStripe(db, asyncEvent(event, 'succeeded')), 'status_mismatch');
  assert.equal((await session.get()).get('reviewRequired'), true);
  assert.equal((await booking.get()).get('status'), 'cancelled');
});

test('delayed success withstands late pending, failure and conflicting amount events', async () => {
  const { event, session, invoice, order } = await setup();
  const success = asyncEvent(event, 'succeeded');
  assert.equal(await reconcileStripe(db, success), 'escrow');
  assert.equal(await reconcileStripe(db, asyncEvent(event, 'pending')), 'stale');
  assert.equal(await reconcileStripe(db, event), 'duplicate');
  assert.equal((await invoice.get()).get('reviewRequired'), undefined);
  assert.equal(await reconcileStripe(db, asyncEvent(event, 'failed')), 'status_mismatch');
  assert.equal((await invoice.get()).get('reviewRequired'), true);
  assert.equal((await session.get()).get('status'), 'paid');
  assert.equal((await order.get()).get('status'), 'pending');
  event.data.object.amount_total = 499;
  assert.equal(await reconcileStripe(db, event), 'event_conflict');
  assert.equal(await reconcileStripe(db, { ...event, id: event.id + 'changed' }), 'amount_mismatch');
  assert.equal((await invoice.get()).get('status'), 'escrow');
});

test('a pending checkout cannot settle against another intent', async () => {
  const { event, invoice } = await setup();
  assert.equal(await reconcileStripe(db, asyncEvent(event, 'pending')), 'awaiting_payment');
  event.data.object.payment_intent += '_other';
  assert.equal(await reconcileStripe(db, asyncEvent(event, 'succeeded')), 'intent_conflict');
  assert.equal((await invoice.get()).get('status'), 'unpaid');
  assert.equal((await invoice.get()).get('reviewRequired'), true);
});

test('dispute received before checkout prevents credit', async () => {
  const { event, invoice } = await setup();
  const intent = event.data.object.payment_intent;
  await db.doc('stripeReviewIntents/' + intent).create({ reviewRequired: true, eventId: 'dispute_' + event.id });
  assert.equal(await reconcileStripe(db, event), 'held_for_review');
  assert.equal((await invoice.get()).get('reviewRequired'), true);
  assert.equal((await db.doc('stripeReceipts/' + intent).get()).exists, false);
});

test('a contradictory payment failure freezes an already queued payout and appears in reviews', async () => {
  const {event,invoice} = await setup();
  assert.equal(await reconcileStripe(db,event),'escrow');
  await invoice.update({status:'paid'});
  const payout = db.doc('payouts/' + invoice.id);
  await payout.create({status:'queued'});
  const failure = asyncEvent(event,'failed');
  assert.equal(await reconcileStripe(db,failure),'status_mismatch');
  assert.equal((await payout.get()).get('status'),'held');
  assert.equal((await db.doc('stripeReviews/' + failure.id).get()).get('status'),'open');
  assert.equal(await reconcileStripe(db,failure),'duplicate');
});

test('OSS-25 payment after partner refusal requires review, never confirms the reservation',async()=>{
  const {session,invoice,order,event}=await setup();
  const booking=db.doc('bookings/'+order.id);
  await booking.create({...(await order.get()).data(),calendarDecision:'unavailable'});
  await invoice.update({billingType:'rental'});
  assert.equal(await reconcileStripe(db,event),'calendar_unavailable');
  assert.equal((await session.get()).get('reviewRequired'),true);
  assert.equal((await invoice.get()).get('status'),'unpaid');
  assert.equal((await booking.get()).get('status'),'pending');
  assert.equal((await db.doc('stripeReviews/'+event.id).get()).get('status'),'open');
});

test('R16 receipt for a basket created outside the quote window requires review', async () => {
  const { session, invoice, event } = await setup();
  const second = db.collection('invoices').doc();
  await second.create({ ...(await invoice.get()).data(), id: second.id, amount: 25 });
  await session.update({ expiresAt: new Date(0), netAmountUsd: 50, stripeInvoiceIds: [invoice.id, second.id].sort() });
  event.data.object.amount_total = 5000;
  assert.equal(await reconcileStripe(db, event), 'quote_expired');
  assert.equal((await session.get()).get('reviewReason'), 'quote_expired');
  for (const row of [invoice, second]) {
    const snapshot = await row.get();
    assert.equal(snapshot.get('reviewRequired'), true);
    assert.equal(snapshot.get('status'), 'unpaid');
  }
});
