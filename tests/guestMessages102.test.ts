import { initializeApp, deleteApp } from 'firebase-admin/app';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';
import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverGuestMessages } from '../server/guestMessages';

test('Guest inbox uses local time, checks host and confirmation, suppresses replay and waits for departure', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST ?? '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp(
    { projectId: 'demo-guest102' },
    crypto.randomUUID(),
  );
  try {
    const db = getFirestore(app);
    const make = (id: string) => db.doc('bookings/' + id);
    const guest = (id: string) =>
      db.collection('users/' + id + '/notifications');
    const now = new Date('2031-01-01T02:00:00Z');
    const b = {
      stayId: 'hotel',
      stayOwnerId: 'host',
      userId: 'buyer',
      checkInDate: '2031-01-02',
      durationMonths: 2,
      durationUnit: 'days',
      destinationId: 'phuket',
      status: 'escrow',
    };
    await db
      .doc('properties/hotel')
      .set({
        title: 'Test',
        ownerId: 'host',
        destinationId: 'phuket',
        rateCard: { guestMessages: { beforeDays: 1, afterDeparture: true } },
      });
    const batch = db.batch();
    batch.set(make('stay'), b);
    for (const [id, change] of Object.entries({
      cancel: { status: 'cancelled' },
      pending: { status: 'pending' },
      wrong: { stayOwnerId: 'other' },
      dispute: { directDispute: true },
      closed: { calendarDecision: 'unavailable' },
    })) {
      batch.set(make(id), { ...b, ...change });
    }
    await batch.commit();
    assert.deepEqual(
      await deliverGuestMessages(db, new Date(now.getTime() - 1)),
      { sent: 0, failed: 0 },
    );
    const result = await Promise.all([
      deliverGuestMessages(db, now),
      deliverGuestMessages(db, now),
    ]);
    assert.equal(result[0].sent + result[1].sent, 1);
    assert.equal(result[0].failed + result[1].failed, 0);
    const inbox = await guest('buyer').get();
    assert.equal(inbox.size, 1);
    assert.equal(inbox.docs[0].get('kind'), 'stay_arrival');
    await inbox.docs[0].ref.delete();
    assert.equal((await deliverGuestMessages(db, now)).sent, 0);
    const out = new Date('2031-01-04T04:10:00Z');
    await make('stay').update({
      arrivedAt: Timestamp.fromDate(new Date('2031-01-02T08:00:00Z')),
    });
    assert.equal((await deliverGuestMessages(db, out)).sent, 0);
    await make('stay').update({ departedAt: Timestamp.fromDate(out) });
    await make('direct').set({
      ...b,
      status: 'completed',
      userId: 'directBuyer',
      directOrderId: 'direct',
      directStatus: 'completed',
      checkOutDate: '2031-01-04',
    });
    assert.equal((await deliverGuestMessages(db, out)).sent, 1);
    assert.equal(
      (await guest('buyer').get()).docs[0].get('kind'),
      'stay_departure',
    );
    assert.equal(
      (await deliverGuestMessages(db, new Date('2031-01-05T01:00:00Z'))).sent,
      1,
    );
    assert.equal(
      (await guest('directBuyer').get()).docs[0].get('kind'),
      'stay_departure',
    );
  } finally {
    await deleteApp(app);
  }
});
