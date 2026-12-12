import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { writeFileSync, readFileSync } from 'node:fs';
import { reconcileStripe } from '../server/stripe';

const stage = process.env.DRILL_STAGE;
assert.ok(stage === 'seed' || stage === 'restore' || stage === 'repeat');
const port = { seed: 18840, restore: 18850, repeat: 18860 }[stage];
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:' + port);
const app = initializeApp({ projectId: 'demo-onestop' });
const db = getFirestore(app);
const sessionId = 'chk_restore',
  uid = 'fixture',
  intent = 'pi_restore';
const event = {
  id: 'evt_restore',
  type: 'checkout.session.completed',
  data: {
    object: {
      id: 'cs_restore',
      metadata: { uid, sessionId },
      payment_status: 'paid',
      amount_total: 2500,
      currency: 'usd',
      payment_intent: intent,
    },
  },
};
const paths = [
  'paymentSessions/' + sessionId,
  'invoices/inv_test',
  'serviceTickets/job_test',
  'stripeEvents/' + event.id,
  'stripeReceipts/' + intent,
  'users/' + uid + '/notifications/pay_inv_test',
  'enquiries/test',
];
const snapshot = async () =>
  (await db.getAll(...paths.map((path) => db.doc(path)))).map((doc) => {
    assert.ok(doc.exists, doc.ref.path);
    return doc.data()!;
  });
try {
  if (stage === 'seed') {
    assert.equal((await db.listCollections()).length, 0);
    const batch = db.batch();
    batch.create(db.doc(paths[0]), {
      uid,
      status: 'open',
      paymentMethod: 'card',
      netAmountUsd: 25,
      stripeSessionId: 'cs_restore',
      stripeInvoiceIds: ['inv_test'],
    });
    batch.create(db.doc(paths[1]), {
      userId: uid,
      paymentReference: sessionId,
      amount: 25,
      id: 'inv_test',
      referenceId: 'job_test',
      billingType: 'service',
      status: 'unpaid',
    });
    batch.create(db.doc(paths[2]), { userId: uid, paymentReference: sessionId, status: 'pending' });
    batch.create(db.doc(paths[6]), {
      userId: uid,
      serviceId: 'job_test',
      status: 'new',
      messages: [{ senderRole: 'client', text: 'Fixture' }],
    });
    await batch.commit();
    assert.equal(await reconcileStripe(db, event), 'escrow');
    writeFileSync('baseline.json', JSON.stringify(await snapshot()), { flag: 'wx' });
  }
  const data = await snapshot();
  assert.deepEqual(JSON.parse(JSON.stringify(data)), JSON.parse(readFileSync('baseline.json', 'utf8')));
  const [session, invoice, job, marker, receipt, notification, lead] = data;
  assert.equal(session.status, 'paid');
  assert.equal(invoice.status, 'escrow');
  assert.equal(marker.outcome, 'escrow');
  assert.equal(receipt.amountCents, invoice.amount * 100);
  assert.equal(receipt.eventId, event.id);
  assert.equal(receipt.sessionId, job.paymentReference);
  assert.equal(session.stripePaymentIntent, intent);
  assert.deepEqual(receipt.invoiceIds, [invoice.id]);
  assert.equal(lead.userId, job.userId);
  assert.equal(lead.serviceId, invoice.referenceId);
  assert.equal(notification.referenceId, invoice.referenceId);
  assert.equal((await db.doc('stripeEvents/evt_other').get()).exists, false);
  console.log(stage, 'PASS 7/7 linked records, USD 25.00');
  if (stage !== 'seed') {
    assert.equal(await reconcileStripe(db, event), 'duplicate');
    assert.deepEqual(await snapshot(), data);
    assert.equal(await reconcileStripe(db, { ...event, id: 'evt_other' }), 'duplicate');
    assert.deepEqual(await snapshot(), data);
    assert.equal((await db.collection('stripeReceipts').get()).size, 1);
    assert.equal((await db.collection('users/fixture/notifications').get()).size, 1);
    assert.equal((await db.doc('stripeEvents/evt_other').get()).get('outcome'), 'duplicate');
    console.log(stage, 'PASS original and new event IDs, one receipt, one notification');
  }
} finally {
  await deleteApp(app);
}
