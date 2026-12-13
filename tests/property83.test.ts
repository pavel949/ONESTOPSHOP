import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownerStatement, statementCsv } from '../src/domain/ownerStatement';
import type { Results } from '../src/domain/businessResults';
import {
  reviewUnits,
  scanUnits,
  linkUnit,
  type Candidate,
} from '../src/services/legacyReview';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import {
  doc,
  setDoc,
  Timestamp,
  getDoc,
  type Firestore,
} from 'firebase/firestore';
test('Reconcile owner by source, date, cost and payment state', () => {
  const date = '2026-01-05',
    assetSource = 'stays',
    assetId = 'one',
    ownerId = 'o';
  const contract = {
    assetSource,
    assetId,
    ownerId,
    start: date,
    end: date,
    mode: 'managed',
    reference: '=alert',
  };
  const row = {
    date,
    assetSource,
    assetId,
    partnerId: ownerId,
    orderSource: 'bookings',
    orderId: 'b',
    source: 'offline',
    state: 'sent',
    feeUsd: 10,
    paidOutUsd: 90,
    payableUsd: 0,
    receivedUsd: 100,
  };
  const cost = {
    id: 'c',
    state: 'paid',
    date,
    source: 'bookings',
    refId: 'b',
    amountCents: 201,
  };
  const data = {
    contracts: [contract],
    costs: [
      cost,
      { ...cost, id: 'x', source: 'stays', refId: 'one', state: 'approved' },
      { ...cost, id: 'y', source: 'serviceTickets' },
    ],
    report: {
      rows: [
        row,
        { ...row, partnerId: 'foreign', orderId: 'foreign' },
        { ...row, source: 'sale', state: 'reversed', orderId: 'r' },
      ],
      direct: { dueUsd: 0 },
      unassignedCount: 0,
    },
  } as unknown as Results;
  const s = ownerStatement(data, ownerId, 'stays:one', '2026-01');
  assert.deepEqual(
    [s.paid, s.fee, s.due, s.expenses, s.paidExpenses, s.unmatched],
    [9000, 1000, 0, 402, 201, 1],
  );
  assert.equal(ownerStatement(data, ownerId, '', '2026-02').expenses, 0);
  assert.match(statementCsv(s), /"'=alert"/);
  Object.assign(data.report.rows[0],{state:'queued',payoutBlocked:true,paidOutUsd:0,payableUsd:70,refundedUsd:20});
  const held=ownerStatement(data,ownerId,'stays:one','2026-01');
  assert.deepEqual([held.due,held.blocked,held.refunded],[0,7000,2000]);
  assert.match(statementCsv(held),/"blocked";"0\.00";"0\.00";"10\.00";"";"70\.00";"20\.00"/);
});
test('No automatic resolution of duplicate addresses, occupied units or floor conflicts', () => {
  const l = {
    id: 'l',
    propertyId: 'p',
    unitCode: ' B1 ',
    status: 'available',
    approvalStatus: 'approved',
    floor: 3,
  } as Candidate['listing'];
  const u = { ...l, id: 'u', unitCode: 'b1' };
  for (const units of [
    [],
    [u, u],
    [{ ...u, floor: 4 }],
    [{ ...u, status: 'sold' as const }],
  ]) {
    assert.equal(reviewUnits([l], units)[0].unit, undefined);
  }
});
test(
  'Operator explicitly associates legacy listing, cannot race or duplicate, seller cannot approve',
  { skip: !process.env.FIRESTORE_EMULATOR_HOST },
  async () => {
    const host = process.env.FIRESTORE_EMULATOR_HOST!;
    assert.match(host, /^127\.0\.0\.1:\d+$/);
    const env = await initializeTestEnvironment({
      projectId: 'demo-onestop',
      firestore: {
        host: '127.0.0.1',
        port: Number(host.split(':')[1]),
        rules: readFileSync('firestore.rules', 'utf8'),
      },
    });
    try {
      const propertyId = 'p83',
        destinationId = 'phuket',
        now = Timestamp.now();
      const base = {
        propertyId,
        unitCode: 'B12',
        ownerId: 'op83',
        status: 'available',
        createdAt: now,
        updatedAt: now,
        offers: [],
      };
      await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, 'properties/p83'), {
          ownerId: 'op83',
          destinationId,
          approvalStatus: 'approved',
        });
        await setDoc(doc(db, 'properties/p83/units/u'), { ...base, id: 'u' });
        await setDoc(doc(db, 'properties/p83/listings/l'), {
          ...base,
          id: 'l',
          approvalStatus: 'approved',
          ownerId: 'seller83',
          offers: [{ mode: 'sale', price: 100000 }],
        });
      });
      const login = (uid: string) =>
        env
          .authenticatedContext(uid, {
            email_verified: true,
            email: uid + '@example.test',
          })
          .firestore() as unknown as Firestore;
      const db = login('op83');
      const [c] = await scanUnits(db, destinationId, propertyId);
      await assert.rejects(linkUnit(login('seller83'), destinationId, c));
      await assert.rejects(linkUnit(db, 'other', c));
      const race = await Promise.allSettled([
        linkUnit(db, destinationId, c),
        linkUnit(db, destinationId, c),
      ]);
      assert.equal(race.filter((x) => x.status === 'fulfilled').length, 1);
      assert.equal(
        (await getDoc(doc(db, 'properties/p83/listings/l'))).get(
          'physicalUnitId',
        ),
        'u',
      );
      assert.equal((await scanUnits(db, destinationId, propertyId)).length, 0);
    } finally {
      await env.cleanup();
    }
  },
);
test('85 already linked addresses are checked before offering another seller the same apartment', () => {
  const base = {
    unitCode: 'A1',
    propertyId: 'p',
    approvalStatus: 'approved',
    status: 'available',
    id: 'l',
  } as Candidate['listing'];
  const unit = { ...base, id: 'u' };
  const linked = { ...base, physicalUnitId: 'u' };
  const next = { ...base, id: 'second' };
  assert.equal(reviewUnits([linked, next], [unit])[0].unit?.id, 'u');
  for (const units of [
    [],
    [unit, { ...unit, id: 'x' }],
    [{ ...unit, unitCode: 'A2' }],
    [{ ...unit, status: 'sold' as const }],
  ]) {
    const issues = reviewUnits([linked, next], units);
    assert.equal(issues.length, 2);
    assert.ok(issues.every((x) => x.problem && !x.unit));
  }
});
test('85 separate contracts on a single agency account do not leak other statements', () => {
  const contracts = ['a', 'b'].map((id) => ({
    id,
    ownerId: 'agency',
    assetId: 'one',
    assetSource: 'stays',
    start: '2026-0' + (id === 'a' ? 1 : 2) + '-01',
    end: '2026-0' + (id === 'a' ? 1 : 2) + '-28',
    counterparty: 'name-' + id,
    reference: id,
  }));
  const costs = contracts.map((c) => ({
    date: c.start,
    id: 'cost-' + c.id,
    source: 'stays',
    refId: 'one',
    amountCents: 99,
    state: 'paid',
  }));
  const data = {
    contracts,
    costs,
    report: { rows: [], direct: { dueUsd: 0 }, unassignedCount: 0 },
  } as unknown as Results;
  const s = ownerStatement(data, 'agency', '', '', 'a');
  assert.equal(s.paidExpenses, 99);
  assert.match(statementCsv(s), /name-a/);
  assert.doesNotMatch(statementCsv(s), /name-b|cost-b/);
  assert.equal(ownerStatement(data, 'agency', '', '', 'unknown').expenses, 0);
});
