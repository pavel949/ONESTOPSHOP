import { it } from 'node:test';
import assert from 'node:assert/strict';
import type { DirectOrder } from '../src/domain/direct';
import { directCsv, directTotals, reconciles } from '../src/domain/directReport';

const row: DirectOrder = {
  id: 'order1',
  supplierId: 'supplier1',
  buyerId: 'buyer1',
  title: 'Test',
  quantity: 1,
  date: '2026-02-01',
  notes: '',
  amountUsd: 100,
  commissionUsd: 10,
  collectedUsd: 10,
  status: 'approved',
  createdAt: '2026-01-15T12:00:00Z',
  receivedAt: '2026-01-29T12:00:00Z',
  approvedAt: '2026-02-01T00:00:00+07:00',
  dueAt: '2026-02-08T00:00:00+07:00',
  payments: [{ reference: 'C-01', amountUsd: 10, at: '2026-03-01T00:00:00+07:00' }],
};

it('assigns receipts and accruals to UTC months and exports UTC timestamps', () => {
  assert.equal(directTotals([row], '2026-01').earned, 1000);
  assert.equal(directTotals([row], '2026-02').collected, 1000);
  assert.equal(directTotals([row], '2026-03').collected, 0);
  assert.match(directCsv([row]), /2026-02-28T17:00:00.000Z/);
});

it('invalid financial timestamps, unknown statuses and malformed payments go to review', () => {
  for (const patch of [
    { approvedAt: 'bad' },
    { approvedAt: '2026-02-30T12:00:00Z' },
    { receivedAt: '2026-01-28' },
    { dueAt: '2026-01-02T00:00:00Z' },
    { payments: [null] },
    { status: 'unknown', collectedUsd: 0, payments: [] },
    { status: 'refunded', collectedUsd: 0, payments: [], refundedAt: 'bad' },
    { payments: [{ ...row.payments[0], reference: '' }] },
    { payments: [{ ...row.payments[0], at: row.receivedAt }] },
  ]) {
    const malformed = { ...row, ...patch } as DirectOrder;
    assert.equal(reconciles(malformed), false);
    const totals = directTotals([malformed]);
    assert.equal(totals.excluded, 1);
    assert.equal(totals.collected + totals.earned + totals.returned, 0);
    assert.match(directCsv([malformed]), /"review"/);
  }
});

it('quarantines both sides of duplicate order IDs and reused receipt references', () => {
  for (const duplicate of [
    row,
    { ...row, id: 'order2', payments: [{ ...row.payments[0], reference: ' c-01 ' }] },
  ]) {
    const rows = [row, duplicate];
    assert.equal(directTotals(rows).excluded, 2);
    assert.equal(directTotals(rows).collected, 0);
    assert.doesNotMatch(directCsv(rows), /"receipt"/);
  }
});
