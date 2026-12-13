import { funnel, campaigns } from '../src/domain/funnel83';
import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { journeyRows, recordChannel } from '../server/journey';
import { channelResult } from '../src/domain/channelResult';
import type { Results } from '../src/domain/businessResults';
test('Tour operator, cross-client rejection, rate snapshot, concurrent edit, partial collection', async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
  const app = initializeApp({ projectId: 'demo-journey82' }, 'journey82');
  try {
    const db = getFirestore(app),
      destination = 'phuket',
      base = { destinationId: destination, userId: 'c' };
    await db
      .doc('enquiries/e')
      .set({ ...base, touch: 'partner:summer:tour7:' + 'a'.repeat(32) });
    await db.doc('enquiries/f').set({ ...base, userId: 'foreign' });
    await db
      .doc('directOrders/x')
      .set({ destinationId: destination, buyerId: 'c', supplierId: 's' });
    await db.doc('businessOperations/phuket/tasks/t').set({
      source: 'directOrders',
      sourceId: 'x',
      assignedTo: 'op',
      status: 'accepted',
    });
    const b = {
      source: 'directOrders',
      destination,
      id: 'x',
      kind: 'operator',
      partner: 'tour7',
      basis: 'fee',
      amount: 1250,
      days: 7,
      lead: 'enquiries_e',
      revision: 0,
      publishTariff: true,
      expectedTariff: 0,
    };
    for (const bad of [
      { lead: 'enquiries_f' },
      { amount: 10001 },
      { destination: 'samui' },
      { kind: 'direct' },
    ])
      await assert.rejects(recordChannel(db, 'owner', { ...b, ...bad }));
    const saved = await Promise.allSettled(
      [1, 2].map(() => recordChannel(db, 'owner', b)),
    );
    assert.equal(saved.filter((x) => x.status === 'fulfilled').length, 1);
    await db
      .doc('slotReservations/s1')
      .set({
        destinationId: destination,
        buyerId: 'c',
        enquiryId: 'e',
        orderId: 'x',
        status: 'confirmed',
        date: '2026-12-15',
        hour: 9,
      });
    await recordChannel(db, 'owner', {
      ...b,
      source: 'enquiries',
      id: 'e',
      lead: '',
      amount: 1300,
      expectedTariff: 1,
    });
    await assert.rejects(
      recordChannel(db, 'owner', {
        ...b,
        revision: 1,
        publishTariff: false,
        tariffRevision: 1,
      }),
      /stale/,
    );
    const rows = await journeyRows(db, destination);
    const item = rows.find((x) => x.id === 'x')!;
    assert.equal(item.jobs[0], 'op · accepted');
    assert.equal(item.lead, 'enquiries_e');
    const data = {
      report: {
        rows: [
          {
            orderId: 'x',
            source: 'direct',
            orderSource: 'directOrders',
            state: 'approved',
            feeUsd: 20,
            receivedUsd: 5,
            dueUsd: 15,
            grossUsd: 200,
            refundedUsd: 0,
          },
        ],
      },
      costs: [
        { source: 'directOrders', refId: 'x', amountCents: 210, state: 'paid' },
      ],
    } as unknown as Results;
    assert.deepEqual(channelResult(item, data), {
      earned: true,
      fee: 2000,
      received: 500,
      due: 1500,
      costs: 210,
      share: 250,
      net: 1540,
      state: 'approved',
    });
    assert.equal(
      channelResult({ ...item, basis: 'flat', amount: 999 }, data)?.share,
      999,
    );
    assert.equal(channelResult({ ...item, basis: 'gross' }, data)?.share, 2500);
    data.costs[0].category = 'marketing';
    const list = funnel(rows, data);
    assert.equal(list.find((x) => x.r.id === 's1')?.phase, 'slot');
    assert.equal(list.find((x) => x.r.id === 'x')?.phase, 'debt');
    const [[campaign, result]] = campaigns(list);
    assert.equal(campaign, 'partner / summer');
    assert.equal(result.orders, 1);
    assert.equal(result.beforeAds - result.spend, 1540);
    data.report.rows[0].review = true;
    assert.equal(channelResult(item, data), null);
  } finally {
    await deleteApp(app);
  }
});
