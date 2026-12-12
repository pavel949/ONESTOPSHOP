import { it } from 'node:test';
import assert from 'node:assert/strict';
import { directCsv, directTotals, reconciles } from '../src/domain/directReport';
import type { DirectOrder } from '../src/domain/direct';
const row: DirectOrder = {
  id: 'direct_1',
  supplierId: 'provider',
  buyerId: 'client',
  title: 'Cleaning',
  notes: 'do not export notes',
  quantity: 1,
  amountUsd: 100,
  commissionUsd: 12,
  collectedUsd: 5,
  status: 'approved',
  date: '2026-01-31',
  createdAt: '2026-01-02T00:00:00Z',
  receivedAt: '2026-01-30T23:00:00Z',
  approvedAt: '2026-01-31T22:00:00Z',
  dueAt: '2026-02-07T22:00:00Z',
  payments: [{ amountUsd: 5, at: '2026-02-10T12:00:00Z', reference: 'P-101' }],
  claim: { amountUsd: 7, reference: 'P-102' },
};
it('reports receipts by UTC month and debt as of now, without counting the claim as money', () => {
  const now = Date.parse('2026-02-11T00:00Z');
  assert.deepEqual(directTotals([row], '2026-01', now), {
    volume: 10000,
    earned: 1200,
    collected: 0,
    returned: 0,
    outstanding: 700,
    late: 700,
    checking: 700,
    excluded: 0,
  });
  assert.deepEqual(directTotals([row], '2026-02', now), {
    volume: 0,
    earned: 0,
    collected: 500,
    returned: 0,
    outstanding: 700,
    late: 700,
    checking: 700,
    excluded: 0,
  });
  assert.equal(directTotals([row], '', Date.parse(row.dueAt!) - 1).late, 0);
});
it('does not recognize cancelled, disputed, undelivered or refunded fees', () => {
  for (const status of ['requested', 'accepted', 'received', 'completed', 'cancelled', 'refunded'] as const) {
    const r = directTotals([
      {
        ...row,
        status,
        dispute: 'test',
        payments: [],
        collectedUsd: 0,
        claim: undefined,
        refundedAt: row.receivedAt,
      },
    ]);
    assert.equal(r.earned + r.outstanding + r.collected, 0);
    assert.equal(r.returned, status === 'refunded' ? 10000 : 0);
  }
});
it('unbalanced collections are quarantined', () => {
  for (const invalid of [
    { ...row, collectedUsd: 6 },
    { ...row, commissionUsd: 3 },
    { ...row, claim: { reference: 'ref', amountUsd: 8 } },
    { ...row, payments: [...row.payments, ...row.payments], collectedUsd: 10 },
  ]) {
    assert.equal(reconciles(invalid), false);
    assert.equal(directTotals([invalid]).excluded, 1);
    assert.equal(directTotals([invalid]).collected, 0);
  }
});
it('CSV separates orders from paid installments and omits customer and notes', () => {
  const csv = directCsv([row]);
  assert.equal(csv.split('\r\n').length, 3);
  assert.match(csv, /"order".*"100.00","12.00",""/);
  assert.match(csv, /"receipt".*"5.00","P-101"/);
  assert.doesNotMatch(csv, /client|export notes|P-102/);
});
