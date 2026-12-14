import { registerOffline } from '../server/offline';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { registerSlots } from '../server/slots';
import { initLedger, ledgerDb } from '../server/ledger';
import { destinationDay } from '../src/domain/destinationClock';

test('Auth + Firestore: restaurant bills and concurrent flower inventory', async (t) => {
  for (const host of [
    process.env.FIRESTORE_EMULATOR_HOST,
    process.env.FIREBASE_AUTH_EMULATOR_HOST,
  ])
    assert.match(host || '', /^127\.0\.0\.1:\d+$/);
  process.env.LEDGER_PROJECT_ID = 'demo-onestop';
  assert.ok(initLedger());
  const db = ledgerDb()!;
  const app = express();
  app.use(express.json());
  registerSlots(app);
  registerOffline(app);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await deleteApp(getApp('ledger'));
  });
  const addr = server.address();
  assert(addr && typeof addr !== 'string');
  const origin = 'http://127.0.0.1:' + addr.port + '/api/slots/';
  const prefix = crypto.randomUUID().slice(0, 8);
  async function actor(name: string) {
    const email = name + prefix + '@example.test',
      password = crypto.randomUUID();
    const { uid } = await getAuth(getApp('ledger')).createUser({
      email,
      password,
      emailVerified: true,
    });
    const auth = await fetch(
      'http://' +
        process.env.FIREBASE_AUTH_EMULATOR_HOST +
        '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    assert.equal(auth.status, 200);
    const { idToken } = await auth.json();
    return { uid, token: idToken };
  }
  const [owner, a, b, admin] = await Promise.all(
    ['owner', 'a', 'b', 'admin'].map(actor),
  );
  await db.doc('admins/' + admin.uid).set({ active: true });
  const date = destinationDay('phuket', new Date(Date.now() + 3 * 86400000));
  const base = { source: 'catalogOfferings', listingId: 'table' + prefix };
  const one = { ...base, listingId: 'flower' + prefix },
    two = { ...base, listingId: 'basket' + prefix },
    service = { source: 'serviceProviders', listingId: 'service' + prefix };
  for (const item of [base, one, two, service])
    await db.doc(item.source + '/' + item.listingId).set({
      id: item.listingId,
      destinationId: 'phuket',
      approvalStatus: 'approved',
      ownerId: owner.uid,
      title: 'QA',
      name: 'QA',
      capacity: 6,
      verticalId: item === base ? 'restaurants' : 'flowers',
      category: 'cleaning',
    });
  for (const id of ['flowers', 'restaurants'])
    await db.doc('catalogVerticals/' + id).set({
      isActive: true,
      group: id === 'flowers' ? 'services' : 'experiences',
    });
  const call = async (
    user: typeof a | null,
    action: string,
    data: object,
    expected = 200,
  ) => {
    const request = () =>
      fetch(origin + action, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: user ? 'Bearer ' + user.token : '',
        },
        body: JSON.stringify(data),
      });
    let resp = await request();
    // This integration suite now exceeds 120 operations from a single loopback IP.
    if (resp.status === 429 && expected !== 429) {
      await resp.text();
      await new Promise((resolve) => setTimeout(resolve, 61000));
      resp = await request();
    }
    assert.equal(resp.status, expected, action + ' returned ' + resp.status);
    return resp.ok ? await resp.json() : null;
  };
  const resource = {
    id: 'shared',
    name: 'QA resource',
    capacity: 6,
    hours: [9, 11],
  };
  const config = { resources: [resource], version: 0 };
  const slot = {
    date,
    hour: 9,
    quantity: 2,
    resourceId: 'shared',
    version: 1,
    requestId: 'one',
    contact: 'Test guest',
  };
  await call(owner, 'configure', { ...base, ...config });
  await call(owner, 'configure', { ...one, ...config });
  const stock = { ...one, quantity: 2, version: 0, note: 'Initial stock' };
  await call(a, 'stock', stock, 403);
  await call(owner, 'stock', stock);
  await call(owner, 'stock', stock, 409);
  const read = await call(a, 'read', { ...one, date });
  assert.equal(read.stock, undefined);
  assert.deepEqual(
    read.slots.map((x: any) => x.remaining),
    [2, 2],
  );
  const orders = await Promise.all(
    [a, b].map(async (actor, i) => {
      const response = await fetch(origin + 'reserve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + actor.token,
        },
        body: JSON.stringify({
          ...slot,
          ...one,
          address: 'QA address',
          requestId: 'flower' + i,
          hour: i ? 11 : 9,
        }),
      });
      return {
        status: response.status,
        id: response.ok ? (await response.json()).id : null,
      };
    }),
  );
  assert.deepEqual(orders.map((o) => o.status).sort(), [200, 409]);
  assert.deepEqual((await call(owner, 'read', { ...one, date })).slots, []);
  const order = orders.find((o) => o.id)!;
  for (let i = 0; i < 2; i++) await call(owner, 'cancel', { id: order.id });
  assert.deepEqual((await call(owner, 'read', { ...one, date })).stock, {
    available: 2,
    version: 3,
  });
  const parts = [
    { name: 'Rose', free: 11, per: 5 },
    { name: 'Wrap', free: 3, per: 1 },
  ];
  await call(owner, 'stock', { ...stock, version: 3, quantity: 6, parts });
  const bouquet = {
    ...slot,
    ...one,
    requestId: 'parts',
    address: 'QA address',
  };
  await call(a, 'reserve', { ...bouquet, quantity: 3 }, 409);
  const held = await call(a, 'reserve', bouquet);
  const snapshot = (await call(owner, 'read', { ...one, date })).stock;
  assert.equal(snapshot.parts[0].free, 1);
  assert.equal(snapshot.parts[1].free, 1);
  await call(owner, 'stock', { ...stock, version: 5, parts: [] }, 409);
  await call(owner, 'stock', {
    ...stock,
    quantity: 4,
    version: 5,
    parts: [{ ...snapshot.parts[0], per: 2 }, snapshot.parts[1]],
  });
  await call(a, 'cancel', { id: held.id });
  const restored = (await call(owner, 'read', { ...one, date })).stock;
  assert.equal(restored.available, 6);
  assert.deepEqual(restored.parts, [{ ...parts[0], per: 2 }, parts[1]]);
  const proof = { receipt: 'QA-891', satang: 190050 };
  for (const i of [0, 1]) {
    const { id } = await call(a, 'reserve', {
      ...base,
      ...slot,
      hour: i ? 11 : 9,
      requestId: 'table' + i,
    });
    const bill = { id, step: 'submit', revision: 0, ...proof };
    await call(owner, 'bill', bill, 409);
    const ref = db.doc('slotReservations/' + id);
    await ref.update({ date: '2020-01-01' });
    const feedback={id,rating:4,comment:'Great lunch'}
    await call(a,'review',feedback,409)
    await call(owner, 'fulfill', { id });
    await call(a,'review',feedback,409)
    await call(a, 'acknowledge', { id });
    await call(b,'review',feedback,403)
    await call(owner,'review',feedback,403)
    await call(a,'review',{...feedback,rating:6},400)
    const review=await call(a,'review',feedback)
    assert.equal((await call(a,'review',feedback)).id,review.id)
    await call(a,'review',{...feedback,rating:2},409)
    const record=(await db.doc('reviews/'+review.id).get()).data()!
    assert.equal(record.targetId,base.listingId)
    assert.equal(record.rating,4)
    assert.notEqual(record.userId,a.uid)
    assert.notEqual(record.referenceId,id)
    if (i) {
      await call(owner, 'bill', bill, 409);
      continue;
    }
    await call(a, 'bill', bill, 403);
    await call(owner, 'bill', { ...bill, satang: 1.5 }, 400);
    await call(owner, 'bill', bill);
    await call(b, 'bill', { id, step: 'accept', revision: 1 }, 403);
    await call(a, 'bill', { id, step: 'reject', revision: 1 });
    await call(owner, 'bill', { ...bill, revision: 2 });
    await call(a, 'bill', { id, step: 'accept', revision: 1 }, 409);
    await call(a, 'bill', { id, step: 'accept', revision: 3 });
    const verify = { ...bill, step: 'verify', revision: 4 };
    await call(owner, 'bill', verify, 403);
    await call(admin, 'bill', { ...verify, satang: proof.satang - 1 }, 409);
    await call(admin, 'bill', { ...verify, receipt: 'ANOTHER' }, 409);
    for (let n = 0; n < 2; n++) await call(admin, 'bill', verify);
    assert.equal((await ref.collection('events').get()).size, 5);
    const saved = (await call(a, 'list', base)).reservations.find(
      (r: any) => r.id === id,
    );
    assert.deepEqual(saved.bill, {
      state: 'verified',
      revision: 5,
      satang: proof.satang,
    });
    assert.equal(saved.status, 'completed');
    assert.ok(!JSON.stringify(saved).includes(proof.receipt));
  }
  // Synthetic paid order and payout proof. HTTP routes enforce the actual link and settlement.
  await call(owner, 'configure', { ...service, ...config });
  const { id: slotId } = await call(a, 'reserve', {
    ...service,
    ...slot,
    requestId: 'slot-link',
  });
  const { id: other } = await call(a, 'reserve', {
    ...service,
    ...slot,
    hour: 11,
    requestId: 'slot-other',
  });
  const invoiceId = 'inv_' + prefix,
    ticket = 'tix_' + prefix,
    session = 'sess_' + prefix;
  const reference = 'CASH-' + prefix.toUpperCase();
  const confirmationId =
    'offline_' + createHash('sha256').update(reference).digest('hex');
  const paymentMethod = 'manager_invoice';
  const common = {
    userId: a.uid,
    paymentMethod,
    paymentReference: session,
    destinationId: 'phuket',
  };
  const docs = db.batch();
  const visit = db.doc('slotReservations/' + slotId);
  const second = db.doc('slotReservations/' + other);
  const invoice = db.doc('invoices/' + invoiceId);
  const scheduled = '2020-01-01';
  docs.update(visit, { date: scheduled });
  docs.update(second, { date: scheduled });
  docs.set(invoice, {
    ...common,
    id: invoiceId,
    payeeId: owner.uid,
    billingType: 'service',
    referenceId: ticket,
    amount: 100,
    currencyCode: 'USD',
    providerPayout: 88,
    platformCommission: 12,
    status: 'paid',
    settledVia: paymentMethod,
    confirmedBy: admin.uid,
    confirmationId,
  });
  const work = db.doc('serviceTickets/' + ticket);
  docs.set(work, {
    ...common,
    id: ticket,
    providerId: service.listingId,
    providerOwnerId: owner.uid,
    status: 'completed',
    quantity: 1,
    price: 100,
    dateScheduled: scheduled,
  });
  docs.set(db.doc('paymentSessions/' + session), {
    uid: a.uid,
    confirmationId,
    netAmountUsd: 100,
    status: 'paid',
    paymentMethod,
  });
  docs.set(db.doc('auditLog/' + confirmationId), {
    action: 'confirm_transfer',
    by: admin.uid,
    amount: 100,
    currency: 'USD',
    paymentMethod,
    reference,
    sessionId: session,
    invoiceIds: [invoiceId],
  });
  docs.set(db.doc('auditLog/release_' + invoiceId), {
    action: 'release',
    amount: 100,
    payout: 88,
  });
  const payout = db.doc('payouts/' + invoiceId);
  docs.set(payout, {
    payeeId: owner.uid,
    invoiceId,
    amountUsd: 88,
    platformCommission: 12,
    status: 'queued',
  });
  await docs.commit();
  const link = { id: slotId, invoiceId };
  await call(owner, 'invoices', link, 403);
  await call(b, 'link', link, 403);
  await call(a, 'link', link, 409);
  await work.update({ quantity: 2 });
  assert.deepEqual((await call(a, 'invoices', link)).matches, [
    { id: invoiceId, order: ticket, amount: 100 },
  ]);
  await call(a, 'link', link);
  await call(a, 'link', link);
  await call(a, 'link', { id: other, invoiceId }, 409);
  assert.equal((await invoice.get()).get('slotReservationId'), slotId);
  assert.equal((await visit.get()).get('invoiceId'), invoiceId);
  const send = () =>
    fetch(origin + '../ledger/record-payout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + admin.token,
      },
      body: JSON.stringify({
        invoiceId,
        payeeId: owner.uid,
        amountUsd: 88,
        currency: 'USD',
        reference: 'PAYOUT-' + prefix,
      }),
    }).then((x) => x.status);
  assert.equal(await send(), 409);
  await call(a, 'report', {
    id: slotId,
    reason: 'customer_dispute',
    note: 'Wrong delivery',
  });
  assert.equal(await send(), 409);
  assert.equal((await payout.get()).get('status'), 'queued');
  assert.equal(
    (await call(admin, 'incidents', { destination: 'phuket' })).cases.find(
      (x: any) => x.id === slotId,
    ).invoiceId,
    invoiceId,
  );
  await call(admin, 'resolve', {
    id: slotId,
    reason: 'resolved',
    note: 'Customer confirmed remedy',
    destination: 'phuket',
    revision: 1,
  });
  assert.equal(await send(), 200);
  assert.equal((await payout.get()).get('status'), 'sent');
});
