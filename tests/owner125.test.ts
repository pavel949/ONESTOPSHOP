import assert from 'node:assert/strict';
import test from 'node:test';
import { results, type Results } from '../src/domain/businessResults';
import {
  loadOwnerSnapshot,
  ownerBreakdown,
  ownerState,
} from '../src/domain/ownerFinance123';

function fixture(destination: string, amount: number): Results {
  const ids = ['A', 'a', 'A1'];
  return {
    contracts: [],
    costs: ids.map((refId) => ({
      id: 'expense-' + refId,
      source: 'bookings',
      refId,
      date: '2026-12-01',
      amountCents: 10,
      category: 'other',
      state: 'paid',
    })),
    report: {
      destination,
      currency: 'USD',
      asOf: '2026-12-01T00:00:00Z',
      reviewCount: 0,
      unassignedCount: 0,
      agents: { shares: [], errors: [] },
      offline: {
        receivedUsd: amount * ids.length,
        refundedUsd: 0,
        heldUsd: 0,
        feeUsd: 3,
        payableUsd: (amount - 1) * ids.length,
        paidOutUsd: 0,
      },
      direct: { collectedUsd: 0, dueUsd: 0, overdueUsd: 0 },
      sales: { receivedUsd: 0, reversedUsd: 0, netUsd: 0 },
      rows: ids.map((id) => ({
        source: 'offline',
        id,
        orderId: id,
        orderSource: 'bookings',
        date: '2026-12-01',
        state: 'queued',
        review: false,
        feeUsd: 1,
        receivedUsd: amount,
        grossUsd: amount,
        payableUsd: amount - 1,
        paidOutUsd: 0,
        refundedUsd: 0,
        heldUsd: 0,
        dueUsd: 0,
      })),
    },
  };
}

test('R27: late response from the old region cannot overwrite new data, even during JSON decoding', async () => {
  const first = new AbortController();
  const published: Results[] = [];
  const errors: string[] = [];
  let resolve!: (snapshot: Results) => void;
  const pending = new Promise<Results>((done) => {
    resolve = done;
  });
  const old = loadOwnerSnapshot(
    'phuket',
    first.signal,
    async () => ({ ok: true, json: () => pending }) as Response,
    (data) => published.push(data),
    (error) => errors.push(error),
  );
  await Promise.resolve();
  first.abort();
  const bali = fixture('bali', 15);
  await loadOwnerSnapshot(
    'bali',
    new AbortController().signal,
    async () => Response.json(bali),
    (data) => published.push(data),
    (error) => errors.push(error),
  );
  resolve(fixture('phuket', 25));
  await old;
  assert.deepEqual(errors, []);
  assert.deepEqual(published, [bali]);
  assert.equal(ownerState(published[0], 'phuket', ''), 'loading');
  assert.equal(ownerState(published[0], 'bali', ''), 'ready');
});

test('R27: exact register, order and expense IDs stay case-sensitive and reconcile to source after switching', () => {
  for (const data of [fixture('phuket', 25), fixture('bali', 15)]) {
    const view = results(data, '', '');
    const find = (query: string) =>
      ownerBreakdown(view, data.report.asOf, query, '');
    const hit = find(' offline/A ');
    assert.equal(hit.lines.length, 1);
    assert.equal(hit.lines[0].receivedUsd, data.report.rows[0].receivedUsd);
    assert.equal(hit.lines[0].id, 'A');
    assert.equal(find('direct/A').lines.length, 0);
    assert.deepEqual(
      find('bookings/A').costs.map((c) => c.id),
      ['expense-A'],
    );
    assert.deepEqual(
      find('cost/expense-a').costs.map((c) => c.refId),
      ['a'],
    );
    assert.equal(find('bookings/A').lines.length, 1);
    assert.equal(find('').lines.length, 3);
  }
});

test('R27: wrong region, duplicate expense, bad totals and access errors suppress the snapshot', async () => {
  const bad = fixture('phuket', 15);
  bad.report.offline.receivedUsd += 0.01;
  const duplicate = fixture('phuket', 15);
  duplicate.costs.push(duplicate.costs[0]);
  for (const response of [
    Response.json(fixture('bali', 15)),
    Response.json(duplicate),
    Response.json(bad),
    new Response(null, { status: 403 }),
    new Response(null, { status: 503 }),
  ]) {
    const errors: string[] = [];
    await loadOwnerSnapshot(
      'phuket',
      new AbortController().signal,
      async () => response,
      () => assert.fail('invalid snapshot published'),
      (error) => errors.push(error),
    );
    assert.equal(errors.length, 1);
    assert.match(
      errors[0],
      response.status === 403 ? /Нет доступа/ : /Не удалось подтвердить/,
    );
  }
});
