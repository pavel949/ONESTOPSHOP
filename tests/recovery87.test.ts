import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthBooks } from '../src/domain/monthBooks86';
import { financialSummary } from '../src/domain/financialSummary';
import type { BusinessReport, Movement } from '../server/businessReport';

test('87 paired supplier recovery offsets the customer refund only in the posting month', () => {
  const books = {
    rows: [
      { id: 'invoice', source: 'offline', date: '2025-01-15', state: 'sent', originalFeeCents: 1200, feeUsd: 0 },
    ],
  } as unknown as BusinessReport;
  const entries: Movement[] = [
    { category: 'receipt', amount: 10000, day: '2025-01-10', document: 'invoice', hash: 'A' },
    { category: 'payout', amount: -8800, day: '2025-01-20', document: 'invoice', hash: 'B' },
    { category: 'refund', amount: -10000, day: '2025-02-01', document: 'invoice', hash: 'C' },
    { category: 'recovery', amount: 8800, day: '2025-02-01', document: 'invoice', hash: 'D' },
  ];
  const jan = monthBooks('2025-01', books, entries, []);
  const feb = monthBooks('2025-02', books, entries, []);
  assert.deepEqual([jan.summary.income, jan.summary.cash, jan.summary.payable], [1200, 1200, 0]);
  assert.deepEqual([feb.summary.income, feb.summary.cash, feb.summary.payable], [-1200, -1200, 0]);
  assert.equal(feb.holds.length, 0);
  assert.deepEqual(
    financialSummary([
      { status: 'paid', amount: 100, partialRefundUsd: 100, providerPayout: 0, platformCommission: 0 },
    ]),
    {
      paid: 0,
      refunded: 100,
      payable: 0,
      commission: 0,
      unpaid: 0,
      escrow: 0,
    },
  );
});
