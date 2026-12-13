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
    await call(owner, 'fulfill', { id });
    await call(a, 'acknowledge', { id });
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
});
