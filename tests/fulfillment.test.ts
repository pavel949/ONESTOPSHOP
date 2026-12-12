import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { fulfillService, setServiceReview } from '../server/fulfillment';

test('Paid service fulfillment is sequential, idempotent and separate from payouts', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(127\.0\.0\.1|localhost):\d+$/);
  const app = initializeApp({ projectId: 'demo-onestop' }, 'supplier-test');
  try {
    const db = getFirestore(app);
    const ticket = db.collection('serviceTickets').doc();
    const invoice = db.collection('invoices').doc();
    const listing = db.collection('catalogOfferings').doc();
    const common = { userId: 'buyer', paymentMethod: 'bank_wire', paymentReference: 'checkout_synthetic' };
    await listing.set({ ownerId: 'supplier' });
    await ticket.set({
      ...common,
      id: ticket.id,
      providerId: listing.id,
      providerOwnerId: 'supplier',
      price: 125,
      status: 'pending',
    });
    await invoice.set({
      ...common,
      id: invoice.id,
      billingType: 'service',
      referenceId: ticket.id,
      payeeId: 'supplier',
      amount: 125,
      status: 'unpaid',
    });
    const run = (action: 'accept' | 'complete', uid = 'supplier') =>
      fulfillService(db, uid, ticket.id, invoice.id, action);
    await assert.rejects(run('accept'));
    await invoice.update({ status: 'escrow', amount: 126 });
    await assert.rejects(run('accept'));
    await invoice.update({ amount: 125 });
    await assert.rejects(run('accept'));
    const proof = db.collection('auditLog').doc();
    await proof.set({
      action: 'confirm_transfer',
      sessionId: common.paymentReference,
      paymentMethod: common.paymentMethod,
      currency: 'USD',
      by: 'operator',
      invoiceIds: [invoice.id],
    });
    await invoice.update({
      confirmationId: proof.id,
      settledVia: common.paymentMethod,
      currencyCode: 'USD',
      confirmedBy: 'operator',
    });
    await invoice.update({refundStartedAt:new Date()});
    await assert.rejects(run('accept'));
    await invoice.update({refundStartedAt:null});
    await assert.rejects(run('accept', 'buyer'));
    await assert.rejects(run('accept', 'other'));
    await assert.rejects(run('complete'));
    await listing.update({ ownerId: 'other' });
    await assert.rejects(run('accept'));
    await listing.update({ ownerId: 'supplier' });
    assert.deepEqual(await Promise.all([run('accept'), run('accept')]), ['in_progress', 'in_progress']);
    assert.equal((await ticket.get()).get('acceptedInvoiceId'), invoice.id);
    await invoice.update({ status: 'refunded' });
    await assert.rejects(run('complete'));
    assert.equal((await ticket.get()).get('status'), 'in_progress');
    await invoice.update({ status: 'escrow' });
    const before = (await invoice.get()).data();
    assert.equal(await run('complete'), 'completed');
    const completed = (await ticket.get()).data();
    assert.equal(completed?.fulfilledBy, 'supplier');
    assert.ok(completed?.fulfilledAt);
    assert.equal(await run('complete'), 'completed');
    await assert.rejects(run('accept'));
    assert.deepEqual((await ticket.get()).data(), completed);
    assert.deepEqual((await invoice.get()).data(), before);
    const review = (uid: string, resolve = false) =>
      setServiceReview(db, uid, invoice.id, 'Service issue', resolve);
    await assert.rejects(review('supplier'));
    assert.equal(await review('buyer'), true);
    const logId = (await invoice.get()).get('serviceReviewId');
    assert.equal((await db.collection('auditLog').doc(logId).get()).get('action'), 'service_review');
    assert.equal(await review('buyer'), true);
    assert.equal((await invoice.get()).get('serviceReviewId'), logId);
    await assert.rejects(review('buyer', true));
    await assert.rejects(review('supplier', true));
    assert.equal(await review('operator', true), false);
    assert.equal((await invoice.get()).get('status'), 'escrow');
    assert.ok((await invoice.get()).get('serviceReviewResolvedAt'));
    await review('buyer');
    assert.equal((await invoice.get()).get('serviceReviewResolvedAt'), undefined);
    await review('operator', true);
    await invoice.update({ reviewRequired: true });
    await assert.rejects(review('operator', true));
  } finally {
    await deleteApp(app);
  }
});
