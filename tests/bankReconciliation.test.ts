import { it } from 'node:test';
import assert from 'node:assert/strict';
import { parseCredits, reconcileCredits, StatementError } from '../src/domain/bankReconciliation';
import type { DirectOrder } from '../src/domain/direct';

const order: DirectOrder = {
  id: 'order',
  supplierId: 'supplier',
  buyerId: 'buyer',
  title: 'Test',
  notes: '',
  quantity: 1,
  date: '2026-01-15',
  createdAt: '2026-01-01T00:00:00Z',
  receivedAt: '2026-01-15T00:00:00Z',
  approvedAt: '2026-01-17T00:00:00Z',
  dueAt: '2026-01-24T00:00:00Z',
  status: 'approved',
  amountUsd: 100,
  commissionUsd: 10,
  collectedUsd: 5.01,
  payments: [{ at: '2026-01-18T00:00:00Z', reference: 'P-01', amountUsd: 5.01 }],
  claim: { reference: 'P-02', amountUsd: 4.99 },
};
const header = 'date,reference,amount,currency\n';
const payment = '2026-01-18,p-01,5.01,USD';
const credits = parseCredits(header + payment);
it('normalizes BOM, quotes, separators, decimal cents, column order and case', () => {
  const file = '\uFEFF"REFERENCE";currency;amount;date\r\n" p-01 ";usd;5.01;2026-01-18\r\n';
  assert.deepEqual(parseCredits(file), credits);
  assert.deepEqual(
    ['5', '5.1', '0.01'].map((x) => parseCredits(header + payment.replace('5.01', x))[0].amount),
    [500, 510, 1],
  );
});
it('does not recognize claims as money or mutate the source', () => {
  const before = structuredClone(order);
  const out = reconcileCredits([order], parseCredits(header + payment + '\n2026-01-19,P-02,4.99,USD'));
  assert.equal(out.matched, 1);
  assert.equal(out.matchedCents, 501);
  assert.equal(out.differences[0].state, 'claim');
  assert.deepEqual(order, before);
});
it('duplicates, invalid orders and amount mismatches are never matches', () => {
  const duplicate = parseCredits(header + payment + '\n2026-02-01,P-01,5.01,USD');
  for (const report of [
    reconcileCredits([order], duplicate, '2026-01'),
    reconcileCredits([order, { ...order, id: 'other' }], credits),
    reconcileCredits([{ ...order, collectedUsd: 7 }], credits),
    reconcileCredits([order], parseCredits(header + payment.replace('5.01', '5'))),
  ]) {
    assert.equal(report.matchedCents, 0);
    assert.equal(report.differences.length, 1);
  }
});
it('flags missing entries on either side and postings across months', () => {
  assert.equal(reconcileCredits([], credits).differences[0].state, 'missingLedger');
  assert.equal(reconcileCredits([order], []).differences[0].state, 'missingBank');
  assert.equal(reconcileCredits([order], credits, '2026-02').differences.length, 0);
  const other = parseCredits(header + payment.replace('01-18', '02-01'));
  assert.equal(reconcileCredits([order], other, '2026-01').differences[0].state, 'month');
});
it('rejects whole file on invalid data, non-USD, formulas, overflow or extra columns', () => {
  for (const bad of ['5.001', '0', '-5', '1e2', '99999999999999999', '=1+1', '']) {
    assert.throws(() => parseCredits(header + payment + '\n' + payment.replace('5.01', bad)), StatementError);
  }
  for (const bad of [
    header,
    header + payment + ',extra',
    header + payment.replace('USD', 'EUR'),
    header + payment.replace('01-18', '02-30'),
    header + payment.replace('p-01', '=CMD'),
    header + (payment + '\n').repeat(10001),
  ]) {
    assert.throws(() => parseCredits(bad), StatementError);
  }
});
