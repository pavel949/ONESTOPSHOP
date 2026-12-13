import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { linkCalendar } from '../server/physicalCalendar';
import { createDirectOrder } from '../server/directOrder';
import { slotCommand } from '../server/slots';
import { setSupplierAvailability } from '../server/supplierAvailability';
import { expireDirectRequests } from '../server/direct';

const date = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
const uid = 'calendar_operator';
const buyer = { uid: 'buyer', email: 'guest@example.test', admin: false };
const listing = { approvalStatus: 'approved', destinationId: 'phuket' };
const init = (t: import('node:test').TestContext) => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp({ projectId: 'demo-onestop' }, crypto.randomUUID());
  t.after(() => deleteApp(app));
  return getFirestore(app);
};

test('one yacht, two agents: contradictory mapping refused, reservations race, expiry and peer closures', async (t) => {
  const db = init(t);
  const members = await Promise.all(
    ['owner1', 'owner2'].map(async (ownerId) => {
      const ref = db.collection('charters').doc();
      await ref.set({
        ...listing,
        ownerId,
        category: 'yacht',
        title: 'Vessel',
        pricePerDay: 100,
        pricePerWeek: 600,
        capacity: 6,
      });
      await db
        .doc('paymentPolicies/charters/items/' + ref.id)
        .set({ ownerId, recipient: 'supplier' });
      return { source: 'charters' as const, listingId: ref.id, ownerId };
    }),
  );
  const input = {
    kind: 'yacht' as const,
    assetId: crypto.randomUUID(),
    members,
    destinationId: 'phuket',
  };
  await linkCalendar(db, uid, input);
  await assert.rejects(
    linkCalendar(db, uid, { ...input, assetId: crypto.randomUUID() }),
  );
  const place = (i: number) =>
    createDirectOrder(
      db,
      'buyer' + i,
      {
        requestId: crypto.randomUUID(),
        source: 'charters',
        listingId: members[i].listingId,
        amountUsd: 100,
        quantity: 1,
        durationUnit: 'days',
        date,
      },
      7,
    );
  const before = process.env.DIRECT_REQUEST_HOLD_MINUTES;
  process.env.DIRECT_REQUEST_HOLD_MINUTES = '15';
  try {
    const results = await Promise.allSettled([place(0), place(1)]);
    assert.equal(results.filter((row) => row.status === 'fulfilled').length, 1);
    const winner = results.findIndex((row) => row.status === 'fulfilled');
    await assert.rejects(place(1 - winner), /Dates unavailable/);
    const success = results[winner];
    assert.ok(success.status === 'fulfilled');
    await db
      .doc('directOrders/' + success.value.id)
      .update({ holdExpiresAt: '2000-01-01T00:00:00.000Z' });
    await expireDirectRequests(db);
    const command = {
      source: 'charters',
      resourceId: members[winner].listingId,
      from: date,
      through: date,
      blocked: true,
    };
    assert.equal(
      await setSupplierAvailability(db, members[winner].ownerId, command),
      200,
    );
    await assert.rejects(place(1 - winner), /Dates unavailable/);
    assert.equal(
      await setSupplierAvailability(db, members[winner].ownerId, {
        ...command,
        blocked: false,
      }),
      200,
    );
    assert.ok((await place(1 - winner)).id);
  } finally {
    if (before == null) delete process.env.DIRECT_REQUEST_HOLD_MINUTES;
    else process.env.DIRECT_REQUEST_HOLD_MINUTES = before;
  }
});

test('slot groups share old reservations by hour, count once and reopen on cancellation', async (t) => {
  const db = init(t);
  const members = await Promise.all(
    ['a', 'b'].map(async (id) => {
      const ref = db.collection('serviceProviders').doc();
      const ownerId = crypto.randomUUID();
      const resourceId = 'van' + id;
      const listingId = ref.id;
      const source = 'serviceProviders';
      await ref.set({
        ...listing,
        ownerId,
        name: 'Delivery',
        category: 'cleaning',
      });
      await slotCommand(db, { uid: ownerId, admin: false }, 'configure', {
        source,
        listingId,
        version: 0,
        resources: [
          { id: resourceId, name: 'Van', capacity: 1, hours: [10, 11] },
        ],
      });
      return { source, listingId, resourceId, ownerId };
    }),
  );
  const reserve = (i: number) =>
    slotCommand(db, buyer, 'reserve', {
      ...members[i],
      date,
      version: 1,
      requestId: crypto.randomUUID(),
      hour: 10,
      quantity: 1,
      contact: 'example',
    });
  const first = await reserve(0);
  await linkCalendar(db, uid, {
    kind: 'slot',
    assetId: crypto.randomUUID(),
    destinationId: 'phuket',
    members,
  });
  await assert.rejects(reserve(1));
  const result = await slotCommand(db, buyer, 'read', { ...members[1], date });
  assert.ok("slots" in result && Array.isArray(result.slots), "Expected a slot calendar response");
  assert.deepEqual(
    result.slots?.map((s) => s.hour),
    [11],
  );
  await slotCommand(db, buyer, 'cancel', { id: first.id });
  const race = await Promise.allSettled([reserve(0), reserve(1)]);
  assert.equal(race.filter((row) => row.status === 'fulfilled').length, 1);
});

test('apartment registry, handover, legacy booking and different unit types across sellers', async (t) => {
  const db = init(t);
  const project = db.collection('properties').doc(),
    unit = project.collection('units').doc(),
    guide = db.collection('projectLinks').doc();
  await project.set(listing);
  await unit.set({ propertyId: project.id, status: 'available' });
  await db
    .collection('projectLinkKeys')
    .doc(project.id)
    .set({ guideId: guide.id });
  await guide.set({ propertyId: project.id, completed: false });
  const members = await Promise.all(
    ['one', 'two'].map(async (ownerId) => {
      const ref = db.collection('properties').doc();
      await ref.set({
        ...listing,
        ownerId,
        propertyClass: 'condo',
        title: 'Suite',
        dealModes: ['rent_short'],
        legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
      });
      const type = ref.collection('unitTypes').doc();
      await type.set({
        propertyId: ref.id,
        ownerId,
        pricePerNight: 50,
        availableCount: 1,
        availabilityStatus: 'available',
      });
      await db
        .doc('paymentPolicies/properties/items/' + ref.id)
        .set({ ownerId, recipient: 'supplier' });
      return {
        source: 'properties' as const,
        listingId: ref.id,
        unitId: type.id,
        ownerId,
      };
    }),
  );
  const input = {
    kind: 'unit' as const,
    assetId: unit.id,
    propertyId: project.id,
    members,
    destinationId: 'phuket',
  };
  await assert.rejects(linkCalendar(db, uid, input));
  await guide.update({ completed: true });
  const place = (i: number) =>
    createDirectOrder(
      db,
      'buyer' + i,
      {
        requestId: crypto.randomUUID(),
        source: 'properties',
        listingId: members[i].listingId,
        unitId: members[i].unitId,
        amountUsd: 100,
        quantity: 2,
        durationUnit: 'days',
        date,
      },
      7,
    );
  const legacy = db.collection('bookings').doc();
  await legacy.create({
    status: 'active',
    stayId: members[0].listingId,
    unitId: members[0].unitId,
    checkInDate: date,
    durationMonths: 1,
    durationUnit: 'days',
  });
  await linkCalendar(db, uid, input);
  await assert.rejects(place(1), /Dates unavailable/);
  await legacy.update({ status: 'cancelled' });
  await unit.update({ status: 'sold' });
  await assert.rejects(place(1), /Calendar binding/);
  await unit.update({ status: 'available' });
  assert.ok((await place(1)).id);
  await assert.rejects(place(0), /Dates unavailable/);
});
