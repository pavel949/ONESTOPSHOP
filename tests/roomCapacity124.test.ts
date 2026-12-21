import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allocateRoom,
  roomPages,
  roomBase,
  type Occupancy,
} from '../src/domain/roomCapacity';

const day = '2031-05-21',
  next = '2031-05-22';
const base = 'hotel_suite';
function busy(id: string, date = day): Occupancy {
  return new Map([[date, new Set([id])]]);
}
test('21st room usable and 22nd refused, matching locks and reservations count once', async () => {
  const legacy = new Map([
    [day, new Set(Array.from({ length: 20 }, (_, i) => 'order' + (i + 1)))],
  ]);
  const locks = new Map(
    Array.from({ length: 20 }, (_, i) => [
      base + '_u' + (i + 1),
      busy('order' + (i + 1)),
    ]),
  );
  const read = async (resource: string) => locks.get(resource) ?? new Map();
  assert.equal(await allocateRoom(base, 21, read, legacy), base + '_u21');
  locks.set(base + '_u21', busy('last'));
  assert.equal(await allocateRoom(base, 21, read, legacy), undefined);
});
test('unknown legacy reservation plus late orphan lock does not overbook', async () => {
  const read = async (resource: string) =>
    resource.endsWith('_u2') ? busy('orphan') : new Map();
  assert.equal(await allocateRoom(base, 2, read, busy('legacy')), undefined);
  assert.equal(await allocateRoom(base, 2, read, busy('orphan')), base + '_u1');
});
test('partial inventory across nights cannot silently move a guest to a different room', async () => {
  const read = async (resource: string) =>
    resource.endsWith('_u2') ? busy('b', next) : busy('a');
  assert.equal(await allocateRoom(base, 2, read), undefined);
});
test('original single key, all 5000 distinct keys, bounded concurrency and early return', async () => {
  assert.deepEqual([...roomPages(base, 1)], [[base]]);
  const longBase = 'a'.repeat(111);
  const longRooms = [...roomPages(longBase, 5000)].flat();
  assert.equal(new Set(longRooms).size, 5000);
  assert(
    longRooms.every((id) => id.length + 12 <= 128 && roomBase(id) === longBase),
  );
  const pages = [...roomPages(base, 5000)];
  assert(pages.every((p) => p.length <= 12));
  assert.equal(new Set(pages.flat()).size, 5000);
  assert.equal(pages.flat().at(-1), base + '_u5000');
  let reads = 0;
  assert.equal(
    await allocateRoom(base, 5000, async () => {
      reads++;
      return new Map();
    }),
    base + '_u1',
  );
  assert.equal(reads, 1);
  for (const n of [0, -1, 1.2, 5001, NaN])
    assert.throws(() => [...roomPages(base, n)], RangeError);
});
test('a failed read is not interpreted as vacancy', async () => {
  await assert.rejects(
    allocateRoom(base, 21, async () => {
      throw Error('offline');
    }),
    /offline/,
  );
});

if (process.env.ROOM_SDK_TEST === '1')
  test('SDK locks for room 21 and direct reservation share one calendar', async (t) => {
    const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
    assert.match(host, /^127\.0\.0\.1:\d+$/);
    const projectId = 'demo-rooms124';
    assert.equal(process.env.GCLOUD_PROJECT, projectId);
    const { initializeApp, deleteApp } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');
    const { initializeTestEnvironment } =
      await import('@firebase/rules-unit-testing');
    const { writeBatch } = await import('firebase/firestore');
    const { build } = await import('esbuild');
    const { createDirectOrder } = await import('../server/directOrder');
    const admin = initializeApp({ projectId }, crypto.randomUUID());
    const db = getFirestore(admin);
    const { inventoryAvailabilityHarness } = await import('./inventoryAvailabilityHarness');
    const availabilityServer = await inventoryAvailabilityHarness(db);
    t.after(() => availabilityServer.close());
    const env = await initializeTestEnvironment({
      projectId,
      firestore: { host: '127.0.0.1', port: +host.split(':')[1] },
    });
    t.after(async () => {
      await env.cleanup();
      await deleteApp(admin);
    });
    const buyer = 'guest',
      store = env
        .authenticatedContext(buyer, { email_verified: true })
        .firestore();
    const { outputFiles } = await build({
      stdin: {
        resolveDir: process.cwd(),
        contents:
          "export * from './src/services/inventory';export {bind} from './src/firebase';",
      },
      write: false,
      bundle: true,
      platform: 'node',
      format: 'esm',
      banner: { js: 'const fetch=(path,init)=>globalThis.fetch(new URL(path,' + JSON.stringify(availabilityServer.origin) + '),init);' },
      plugins: [
        {
          name: 'bind-local',
          setup(b) {
            b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
              path: import.meta.resolve('firebase/firestore'),
              external: true,
            }));
            b.onLoad({ filter: /\/src\/firebase(Errors)?\.ts$/ }, () => ({
              contents: 'export let db; export const auth=null; export function bind(s){db=s}',
            }));
          },
        },
      ],
    });
    const client = await import(
      'data:text/javascript;base64,' +
        Buffer.from(outputFiles[0].text).toString('base64')
    );
    client.bind(store);
    const listingId = 'hotel' + crypto.randomUUID(),
      ownerId = 'host',
      unitId = 'suite';
    const key = client.inventoryResourceId(listingId, unitId);
    const unit = { unitId, pricePerNight: 100, availableCount: 21 };
    const ref = db.doc('properties/' + listingId);
    const date = new Date(Date.now() + 14 * 86400000)
      .toISOString()
      .slice(0, 10);
    const nights = client.nightsFor(date, 2, 'days');
    const setup = db.batch();
    setup.create(ref, {
      ownerId,
      title: 'QA',
      destinationId: 'phuket',
      dealModes: ['rent_short'],
      approvalStatus: 'approved',
      legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
      unitSummaries: [unit],
    });
    setup.create(ref.collection('unitTypes').doc(unitId), unit);
    setup.create(db.doc('paymentPolicies/properties/items/' + listingId), {
      ownerId,
      recipient: 'supplier',
    });
    for (let i = 1; i <= 20; i++) {
      const resourceId = key + '_u' + i,
        bookingId = 'legacy_' + resourceId;
      setup.create(db.doc('bookings/' + bookingId), {
        unitId,
        status: 'active',
        stayId: listingId,
        checkInDate: date,
        durationMonths: 2,
        durationUnit: 'days',
      });
      for (const slot of nights)
        setup.create(db.doc('inventoryLocks/' + resourceId + '__' + slot), {
          resourceId,
          slot,
          bookingId,
        });
    }
    await setup.commit();
    const direct = () =>
      createDirectOrder(
        db,
        'another',
        {
          requestId: crypto.randomUUID(),
          source: 'properties',
          listingId,
          unitId,
          date,
          amountUsd: 200,
          quantity: 2,
          durationUnit: 'days',
        },
        7,
      );
    const stage = async () => {
      const batch = writeBatch(store as never);
      await client.stageInventoryLocks({
        batch,
        base: key,
        capacity: 21,
        nights,
        userId: buyer,
        bookingId: 'hold',
      });
      await batch.commit();
    };
    assert.equal((await client.fetchFullyBookedNights(key, 21)).size, 0);
    await stage();
    const refs = nights.map((slot: string) =>
      db.doc('inventoryLocks/' + key + '_u21__' + slot),
    );
    for (const row of await db.getAll(...refs))
      assert.equal(row.get('bookingId'), 'hold');
    await assert.rejects(direct(), /Dates unavailable/);
    await Promise.all(
      refs.map((r: FirebaseFirestore.DocumentReference) => r.delete()),
    );
    const result = await direct();
    for (const row of await db.getAll(...refs))
      assert.equal(row.get('bookingId'), result.id);
    assert.deepEqual(
      [...(await client.fetchFullyBookedNights(key, 21))].sort(),
      nights,
    );
    await assert.rejects(stage(), /Dates no longer available/);
    await assert.rejects(direct(), /Dates unavailable/);
  });
