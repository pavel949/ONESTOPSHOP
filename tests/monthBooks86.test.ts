import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  monthBooks,
  balanceInput,
  statementBalance,
} from '../src/domain/monthBooks';
import type { BusinessReport, Movement } from '../server/businessReport';
import type { Cost } from '../server/businessCosts';
const move = (
  document: string,
  day: string,
  amount: number,
  category: string,
): Movement => ({ document, day, amount, category, hash: 'a'.repeat(64) });
test('monthly statements use original fee until partial refund, preserve separate obligations across periods', () => {
  const books = {
    rows: [
      {
        source: 'offline',
        id: 'invoice',
        date: '2025-02-03',
        partnerId: 'owner',
        feeUsd: 8,
        originalFeeCents: 1000,
      },
      {
        source: 'direct',
        id: 'direct',
        date: '2025-02-03',
        partnerId: 'owner',
        feeUsd: 7,
      },
      { source: 'sale', id: 'sale', partnerId: 'developer' },
    ],
  } as BusinessReport;
  const moves = [
    move('invoice', '2025-01-30', 10000, 'receipt'),
    move('invoice', '2025-03-01', -2000, 'refund'),
    move('invoice', '2025-04-12', -7200, 'payout'),
    move('direct', '2025-03-13', 200, 'collection'),
    move('sale', '2025-02-03', 300, 'sale'),
    move('sale', '2025-04-21', -300, 'reversal'),
    move('bill', '2025-04-22', -900, 'cost'),
  ];
  const costs = [
    { date: '2025-02-13', id: 'bill', state: 'paid', amountCents: 900 },
  ] as Cost[];
  const get = (m: string) => monthBooks('2025-0' + m, books, moves, costs);
  assert.equal(get('1').summary.held, 10000);
  assert.deepEqual(get('2').summary, {
    income: 2000,
    cash: 300,
    held: 0,
    payable: 9000,
    due: 700,
    expense: 900,
    margin: 1100,
    unpaid: 900,
  });
  assert.equal(get('3').summary.margin, -200);
  assert.equal(get('3').partners.find((p) => p.id === 'owner')?.payable, 7200);
  assert.deepEqual(get('4').summary, {
    income: -300,
    cash: -8400,
    held: 0,
    payable: 0,
    due: 500,
    expense: 0,
    margin: -300,
    unpaid: 0,
  });
  assert.equal(get('4').holds.length, 0);
  books.rows[0].payoutBlocked = true;
  assert.deepEqual(get('3').holds, ['offline/invoice']);
});
test('the share kept on a company listing is income, not a debt to a supplier', () => {
  const books = { rows: [{ source: 'offline', id: 'own', date: '2025-02-03', partnerId: 'me', feeUsd: 12, retainedCents: 8800 }] } as unknown as BusinessReport;
  const get = (m: string) => monthBooks('2025-0' + m, books, [move('own', '2025-01-30', 10000, 'receipt')], []);
  assert.equal(get('1').summary.held, 10000);
  assert.equal(get('2').summary.income, 10000);
  assert.equal(get('2').summary.payable, 0);
  assert.equal(get('3').summary.income, 0);
});
test('bank totals preserve signed cents and must agree with both adjacent periods', () => {
  assert.equal(balanceInput(' -0,01 '), -1);
  assert.throws(() => balanceInput('0.001'));
  assert.throws(() => statementBalance(10, { opening: 0.5, closing: 10.5 }));
  const balances = { opening: 1200, closing: 1000 };
  assert.ok(statementBalance(-200, balances, 1200, 1000).valid);
  assert.ok(!statementBalance(-200, balances, 1200, 1001).valid);
  assert.ok(!statementBalance(-200, balances, 1201).valid);
  assert.ok(!statementBalance(-201, balances).valid);
});
