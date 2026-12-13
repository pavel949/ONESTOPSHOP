import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {getBytes,uploadBytes,ref} from 'firebase/storage';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const stage = process.env.DRILL_STAGE;
const port = { seed: 18740, restore: 18750, repeat: 18760 }[stage];
assert.ok(Number.isInteger(port));
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:' + port);
assert.equal(process.env.FIREBASE_STORAGE_EMULATOR_HOST,'127.0.0.1:'+(port+4));
const env=await initializeTestEnvironment({projectId:'demo-onestop',storage:{host:'127.0.0.1',port:port+4}});
const owner=env.authenticatedContext('alice',{email_verified:true}).storage();
const other=env.authenticatedContext('bob',{email_verified:true}).storage();
const anon=env.unauthenticatedContext().storage();
const file='users/alice/kyc/passport/1_pass.pdf', photo='listings/alice/prop1/1_cover.jpg';
const app = initializeApp({ projectId: 'demo-onestop' });
const db = getFirestore(app);
const at = Timestamp.fromMillis(Date.UTC(2026, 0, 2));
const iso = at.toDate().toISOString();
const digest = data => createHash('sha256').update(data).digest('hex');
const confirmationId = 'offline_' + digest('TEST-WIRE-1');
const disbursementId = digest('TEST-OUT-1');
const feeId = 'offline_' + digest('TEST-FEE-1');
const collectionEvent = { orderId: 'd1', by: 'ops', at: iso, amountUsd: 5.25, currency: 'USD', reference: 'TEST-FEE-1' };
const cashCheck = { by: 'ops', at, credits: 10525, debits: 9000, currency: 'USD',
  version: 1, matched: 4, digest: digest('synthetic-month') };
const checkPath = 'businessOperations/phuket/cashChecks/2026-01';
const fixtures = {
  'businessStaff/employee': { role: 'accountant', active: false, destinationId: 'phuket', revokedAt: at },
  'businessCosts/c1': { state: 'paid', amountCents: 200, paymentRef: 'TEST-EXPENSE', destinationId: 'phuket', version: 3 },
  'businessCosts/c1/events/3': { action: 'pay', by: 'employee', at },
  // The production ledger writes its monthly summaries without creating the parent document.
  [checkPath]: cashCheck,
  [checkPath + '/versions/1']: cashCheck,
  'slotReservations/r1': { status: 'disputed', destinationId: 'phuket' },
  'slotReservations/r1/events/1': { action: 'dispute', at },
  'appMeta/ledger': { serverEnforced: true, updatedAt: at },
  'serviceTickets/t1': { id: 't1', userId: 'buyer', providerOwnerId: 'supplier', status: 'completed', price: 100 },
  'invoices/i1': {
    id: 'i1', referenceId: 't1', status: 'paid', amount: 100, currencyCode: 'USD',
    platformCommission: 12, providerPayout: 88, userId: 'buyer', payeeId: 'supplier',
    paymentMethod: 'bank_wire', paymentReference: 'chk_demo001', confirmationId, confirmedBy: 'ops', settledVia: 'bank_wire',
  },
  'paymentSessions/chk_demo001': { uid: 'buyer', status: 'paid', paymentMethod: 'bank_wire', confirmationId },
  ['auditLog/' + confirmationId]: {
    action: 'confirm_transfer', paymentMethod: 'bank_wire', sessionId: 'chk_demo001',
    invoiceIds: ['i1'], currency: 'USD', amount: 100, at, by: 'ops',
  },
  'auditLog/release_i1': { action: 'release', amount: 100, payout: 88, at },
  'payouts/i1': { invoiceId: 'i1', payeeId: 'supplier', amountUsd: 88, status: 'sent', platformCommission: 12, disbursementId },
  ['offlineDisbursements/' + disbursementId]: {
    invoiceId: 'i1', payeeId: 'supplier', amountUsd: 88, currency: 'USD', reference: 'TEST-OUT-1', at, by: 'ops',
  },
  'directOrders/d1': {
    id: 'd1', buyerId: 'buyer', supplierId: 'supplier', status: 'approved', amountUsd: 200,
    commissionUsd: 20, collectedUsd: 5.25, payments: [{ amountUsd: 5.25, reference: 'TEST-FEE-1', at: iso }],
  },
  ['auditLog/' + feeId]: { ...collectionEvent, action: 'collect' },
  'auditLog/direct1': { ...collectionEvent, action: 'direct_collect' },
  'users/supplier': { uid: 'supplier' },
  'users/supplier/notifications/direct1': { id: 'direct1', read: false, at },
};

// Compare all paths and data, including nested collections, against the independent fixture.
async function readAll(parent, result) {
  for (const col of await parent.listCollections()) {
    // Include missing ancestors, which are invisible to a regular document query.
    for (const ref of await col.listDocuments()) {
      const doc = await ref.get();
      if (doc.exists) result[ref.path] = doc.data();
      await readAll(ref, result);
    }
  }
  return result;
}

try {
  const privateBytes=Buffer.from('%PDF-1.4 TEST ONLY'),photoBytes=Buffer.from([255,216,255,217]);
  if(stage==='seed'){
    await uploadBytes(ref(owner,file),privateBytes,{contentType:'application/pdf'});
    await uploadBytes(ref(owner,photo),photoBytes,{contentType:'image/jpeg'});
  }
  assert.equal(digest(Buffer.from(await getBytes(ref(owner,file)))),digest(privateBytes));
  assert.equal(digest(Buffer.from(await getBytes(ref(anon,photo)))),digest(photoBytes));
  await assertFails(getBytes(ref(other,file)));
  await assertFails(getBytes(ref(anon,file)));
  await assertFails(uploadBytes(ref(other,photo),photoBytes,{contentType:'image/jpeg'}));
  console.log(stage,'PASS Storage byte digests, private owner access, public photo, forbidden reads and overwrite');
  if (stage === 'seed') {
    assert.equal((await db.listCollections()).length, 0, 'Source emulator must be empty');
    const batch = db.batch();
    for (const [path, data] of Object.entries(fixtures)) batch.create(db.doc(path), data);
    await batch.commit();
  }
  const actual = await readAll(db, {});
  assert.deepEqual(actual, fixtures);
  const inv = actual['invoices/i1'];
  const order = actual['directOrders/d1'];
  const payout = actual['offlineDisbursements/' + actual['payouts/i1'].disbursementId];
  assert.equal(inv.amount - inv.platformCommission, payout.amountUsd);
  assert.equal(actual['paymentSessions/' + inv.paymentReference].confirmationId, inv.confirmationId);
  assert.ok(actual['auditLog/' + inv.confirmationId].invoiceIds.includes(inv.id));
  assert.equal(order.payments.reduce((s, p) => s + p.amountUsd, 0), order.collectedUsd);
  assert.equal(order.commissionUsd - order.collectedUsd, 14.75);
  const check = actual[checkPath];
  assert.deepEqual(check, actual[checkPath + '/versions/' + check.version]);
  assert.equal(check.credits, Math.round(100 * (inv.amount + order.collectedUsd)));
  assert.equal(check.debits, payout.amountUsd * 100 + actual['businessCosts/c1'].amountCents);
  assert.equal(actual['businessStaff/employee'].active, false);
  console.log(stage, 'PASS', Object.keys(actual).length, 'documents, payout USD 88, debt USD 14.75');
  if (stage === 'restore') {
    // A new write to the first restored database must not appear in the second import.
    await db.doc('sentinels/after_snapshot').create({ test: true });
    assert.equal((await db.doc('sentinels/after_snapshot').get()).exists, true);
    console.log('PASS post-snapshot marker written only to first recovered database');
  }
} finally {
  await env.cleanup();
  await deleteApp(app);
}
