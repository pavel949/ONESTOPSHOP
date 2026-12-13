import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { businessReport,readBooks,type Movement } from '../server/businessReport';
import { createDirectOrder } from '../server/directOrder';

test('Phuket books isolate destinations, deposits and supplier volume, check evidence and exclude broken rows', async (t) => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp({ projectId: 'demo-report81' }, 'report');
  t.after(() => deleteApp(app));
  const db = getFirestore(app);
  const destinationId = 'phuket',
    ownerId = 'owner',
    userId = 'buyer',
    by = 'manager',
    currency = 'USD';
  const at = Timestamp.fromDate(new Date('2026-02-02T10:00:00Z'));
  const code = (reference: string) => 'offline_' + createHash('sha256').update(reference).digest('hex');
  const batch = db.batch();
  const write = (path: string, data: object) => batch.set(db.doc(path), data);
  const confirmationId = code('REFERENCE01'),
    paymentMethod = 'bank_wire',
    paymentReference = 'session';
  write('invoices/i', {
    id: 'i',
    billingType: 'service',
    paymentReference,
    referenceId: 'ticket',
    destinationId,
    userId,
    payeeId: ownerId,
    status: 'paid',
    amount: 100,
    providerPayout: 90,
    platformCommission: 10,
    currencyCode: currency,
    confirmationId,
    paymentMethod,
    settledVia: paymentMethod,
    confirmedBy: by,
  });
  write('serviceTickets/ticket', {
    userId,
    providerOwnerId: ownerId,
    destinationId,
    providerId: 'provider',
    price: 100,
    paymentMethod,
    paymentReference,
  });
  write('serviceProviders/provider', {
    destinationId,
    ownerId,
    name: 'Synthetic',
    approvalStatus: 'approved',
    priceAmount: 100,
    commissionOverridePct: 12,
  });
  write('paymentSessions/session', {
    uid: userId,
    paymentMethod,
    status: 'paid',
    confirmationId,
    netAmountUsd: 100,
  });
  write('auditLog/' + confirmationId, {
    reference: 'REFERENCE01',
    action: 'confirm_transfer',
    sessionId: paymentReference,
    paymentMethod,
    currency,
    invoiceIds: ['i'],
    amount: 100,
    by,
    at,
  });
  write('auditLog/release_i', { action: 'release', amount: 100, payout: 90, at });
  write('payouts/i', { amountUsd: 90, payeeId: ownerId, platformCommission: 10, status: 'queued' });
  write('invoices/other', { paymentMethod, destinationId: 'outside' });
  write('invoices/unknown', { paymentMethod });
  const sale = {
    projectId: 'house',
    ownerId,
    userId,
    destinationId,
    dealMode: 'buy_new',
    agreedPriceUsd: 10000,
  };
  write('deals/d', { ...sale, id: 'd', stage: 'closed' });
  const commission = { dealId: 'd', currency, commissionUsd: 300, agreedPriceUsd: 10000, rateBps: 300 };
  write('saleCommissions/d', {
    ...sale,
    ...commission,
    status: 'received',
    reference: 'REFERENCE02',
    unitId: null,
    receivedAt: at,
    receivedBy: by,
  });
  write('auditLog/' + code('REFERENCE02'), {
    ...commission,
    action: 'sale_receive',
    by,
    at,
    reference: 'REFERENCE02',
  });
  await batch.commit();
  const { id } = await createDirectOrder(
    db,
    userId,
    {
      requestId: crypto.randomUUID(),
      source: 'serviceProviders',
      listingId: 'provider',
      quantity: 1,
      date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      amountUsd: 100,
    },
    7,
  );
  const payment = { amountUsd: 2.25, reference: 'REFERENCE03', at: at.toDate().toISOString() };
  await db.doc('directOrders/' + id).update({
    status: 'approved',
    receivedAt: payment.at,
    completedAt: payment.at,
    approvedAt: payment.at,
    dueAt: payment.at,
    collectedUsd: payment.amountUsd,
    payments: [payment],
  });
  await db
    .doc('auditLog/' + code(payment.reference))
    .set({ ...payment, by, action: 'collect', orderId: id, currency });
  const report = await businessReport(db, destinationId);
  {
    const entries:Movement[]=[];
    await db.runTransaction(tx=>readBooks(db,destinationId,tx,entries),{readOnly:true});
    assert.deepEqual(entries.map(e=>e.amount).sort((a,b)=>a-b),[225,10000,30000]);
    assert.ok(!JSON.stringify(entries).includes('REFERENCE'));
  }
  assert.equal(report.unassignedCount, 1);
  assert.equal(report.reviewCount, 0);
  assert.equal(report.rows.length, 3);
  assert.deepEqual(report.direct, { collectedUsd: 2.25, dueUsd: 9.75, overdueUsd: 9.75 });
  assert.deepEqual(report.sales, { receivedUsd: 300, reversedUsd: 0, netUsd: 300 });
  assert.deepEqual(report.offline, {
    receivedUsd: 100,
    refundedUsd: 0,
    heldUsd: 0,
    feeUsd: 10,
    payableUsd: 90,
    paidOutUsd: 0,
  });
  assert.ok(!JSON.stringify(report).includes('REFERENCE'));
  assert.deepEqual(
    report.rows.map((r) => r.orderSource),
    ['serviceTickets', 'directOrders', 'deals'],
  );
  assert.deepEqual(
    report.rows.map((r) => r.date),
    Array(3).fill('2026-02-02'),
  );
  await db
    .doc('saleCommissions/d')
    .update({
      status: 'reversed',
      reversalReference: 'REFERENCE04',
      reversedBy: by,
      reversedAt: at,
      reason: 'Correction',
    });
  await db
    .doc('auditLog/' + code('REFERENCE04'))
    .set({ ...commission, by, at, action: 'sale_reverse', reference: 'REFERENCE04', reason: 'Correction' });
  await db.doc('directOrders/' + id).update({ depositUsd: 25 });
  const adjustment = await businessReport(db, destinationId);
  {
    const entries:Movement[]=[];
    await db.runTransaction(tx=>readBooks(db,destinationId,tx,entries),{readOnly:true});
    assert.deepEqual(entries.map(e=>e.amount).sort((a,b)=>a-b),[-30000,10000,30000]);
    assert.ok(!JSON.stringify(entries).includes('REFERENCE'));
  }
  assert.deepEqual(adjustment.sales, { receivedUsd: 300, reversedUsd: 300, netUsd: 0 });
  assert.equal(adjustment.reviewCount, 1);
  assert.equal(adjustment.direct.collectedUsd, 0);
  await db.doc('directOrders/' + id).update({ depositUsd: 0 });

  await db.doc('directOrders/' + id).update({ payments: [payment, payment], collectedUsd: 4.5 });
  await db.doc('saleCommissions/d').update({ commissionUsd: 350 });
  await db.doc('auditLog/' + confirmationId).update({ amount: 99 });
  const next = await businessReport(db, destinationId);
  assert.equal(next.reviewCount, 3);
  assert.equal(next.direct.collectedUsd + next.sales.netUsd + next.offline.receivedUsd, 0);
});
