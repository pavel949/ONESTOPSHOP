import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { registerSlots } from '../server/slots';
import { initLedger, ledgerDb } from '../server/ledger';
import { setSupplierAvailability } from '../server/supplierAvailability';
import { destinationDay } from '../src/domain/destinationClock';

test('Auth + Firestore: table exclusivity, pooled delivery, closures and CRM consistency', async (t) => {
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
    await db
      .doc(item.source + '/' + item.listingId)
      .set({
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
    await db
      .doc('catalogVerticals/' + id)
      .set({
        isActive: true,
        group: id === 'flowers' ? 'services' : 'experiences',
      });
  const call = async (
    user: typeof a | null,
    action: string,
    data: object,
    expected = 200,
  ) => {
    const resp = await fetch(origin + action, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: user ? 'Bearer ' + user.token : '',
      },
      body: JSON.stringify(data),
    });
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
  await call(null, 'read', { ...base, date }, 401);
  assert.equal((await call(a, 'read', { ...base, date })).version, 0);
  await call(a, 'configure', { ...base, ...config }, 403);
  await call(
    owner,
    'configure',
    { ...base, ...config, resources: [{ ...resource, capacity: 7 }] },
    400,
  );
  await call(owner, 'configure', { ...base, ...config });
  await call(owner, 'configure', { ...base, ...config }, 409);
  const read = await call(a, 'read', { ...base, date });
  assert.equal(read.zone, 'Asia/Bangkok');
  assert.equal(read.slots.length, 2);
  const reserve = { ...base, ...slot };
  const deliveryPoint = { lat: 7.888, lng: 98.333 };
  await call(a, 'reserve', { ...reserve, deliveryPoint }, 400);
  await call(a, 'reserve', { ...reserve, date: '2026-02-31' }, 400);
  await call(a, 'reserve', { ...reserve, quantity: 7 }, 409);
  await call(a, 'reserve', { ...reserve, hour: 10 }, 409);
  const races = await Promise.all(
    [a, b].map(async (user) => {
      const resp = await fetch(origin + 'reserve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + user.token,
        },
        body: JSON.stringify(reserve),
      });
      return {
        user,
        status: resp.status,
        id: resp.ok ? (await resp.json()).id : null,
      };
    }),
  );
  assert.deepEqual(races.map((r) => r.status).sort(), [200, 409]);
  const { user, id } = races.find((r) => r.id)!;
  const other = user === a ? b : a;
  assert.equal((await call(user, 'reserve', reserve)).id, id);
  await call(user, 'reserve', { ...reserve, quantity: 3 }, 409);
  await call(user, 'reserve', { ...reserve, requestId: 'twice' }, 409);
  assert.equal(
    (await call(other, 'list', { ...base, date })).reservations.length,
    0,
  );
  assert.equal(
    (await call(owner, 'list', { ...base, date })).reservations[0].contact,
    'Test guest',
  );
  assert.equal((await call(user, 'list', base)).reservations.length, 1);
  assert.equal((await call(a, 'read', { ...base, date })).slots.length, 1);
  const crm = db.doc('enquiries/' + id);
  assert.equal((await crm.get()).get('status'), 'scheduled');
  const close = () =>
    setSupplierAvailability(db, owner.uid, {
      source: base.source,
      resourceId: base.listingId,
      from: date,
      through: date,
      blocked: true,
    });
  assert.equal(await close(), 409);
  await call(admin, 'configure', { ...base, version: 1, resources: [] }, 409);
  await call(other, 'cancel', { id }, 403);
  await call(user, 'cancel', { id });
  await call(user, 'cancel', { id });
  assert.equal((await crm.get()).get('status'), 'closed');
  assert.equal(await close(), 200);
  assert.deepEqual((await call(a, 'read', { ...base, date })).slots, []);
  await call(other, 'reserve', reserve, 409);
  await call(admin, 'configure', { ...base, version: 1, resources: [] });
  await call(owner, 'configure', { ...one, ...config });
  await call(
    owner,
    'configure',
    { ...two, ...config, resources: [{ ...resource, capacity: 7 }] },
    409,
  );
  await call(owner, 'configure', { ...two, ...config });
  const delivery = { ...one, ...slot, requestId: 'flower', quantity: 4 };
  await call(a, 'reserve', delivery, 400);
  const flower = await call(a, 'reserve', {
    ...delivery,
    address: 'QA test address',
  });
  assert.equal((await call(a, 'read', { ...two, date })).slots[0].remaining, 2);
  await call(
    b,
    'reserve',
    { ...delivery, ...two, address: 'QA test address' },
    409,
  );
  await call(admin, 'cancel', { id: flower.id });
  const pin = { ...delivery, requestId:'pin', deliveryPoint };
  await call(a, 'reserve', { ...pin, deliveryPoint:{lat:0,lng:181} }, 400);
  const located = await call(a, 'reserve', pin);
  assert.equal((await call(a, 'reserve', pin)).id, located.id);
  await call(a, 'reserve', { ...pin, deliveryPoint: { ...deliveryPoint, lat: 7.84 } }, 409);
  for (const actor of [owner, admin, a]) {
    const list = await call(actor, 'list', { ...one, date });
    assert.deepEqual(list.reservations.find((r:{id:string})=>r.id===located.id).deliveryPoint, deliveryPoint);
  }
  assert.equal((await call(b, 'list', { ...one, date })).reservations.length, 0);
  const thread = (await db.doc('enquiries/' + located.enquiryId).get()).data();
  assert.ok(thread);
  assert.equal(JSON.stringify(thread).includes('98.333'), false);
  assert.equal(JSON.stringify(await call(b, 'read', { ...one, date })).includes('98.333'), false);
  // The supplier's attestation does not close the case or certify payment.
  await call(owner,'fulfill',{id:located.id},409);
  await call(a,'fulfill',{id:located.id},403);
  await call(a,'acknowledge',{id:located.id},409);
  const proof = db.doc('slotReservations/'+located.id);
  await proof.update({date:'2020-01-01'});
  await call(b,'fulfill',{id:located.id},403);
  for(let i=0;i<2;i++) assert.equal((await call(owner,'fulfill',{id:located.id})).status,'fulfilled');
  assert.equal((await db.doc('enquiries/'+located.enquiryId).get()).get('status'),'scheduled');
  await call(owner,'acknowledge',{id:located.id},403);
  for(let i=0;i<2;i++) assert.equal((await call(a,'acknowledge',{id:located.id})).status,'completed');
  assert.equal((await proof.get()).get('acknowledgedBy'),a.uid);
  assert.equal((await db.doc('enquiries/'+located.enquiryId).get()).get('status'),'closed');
  await call(admin, 'configure', { ...service, ...config });
  const booking = await call(a, 'reserve', {
    ...service,
    ...slot,
    requestId: 'clean',
    deliveryPoint,
  });
  await db
    .doc(service.source + '/' + service.listingId)
    .update({ approvalStatus: 'rejected' });
  await call(b, 'reserve', { ...service, ...slot, requestId: 'other' }, 404);
  await call(owner, 'cancel', { id: booking.id });
  assert.equal(
    (await call(a, 'list', service)).reservations[0].status,
    'cancelled',
  );
});
