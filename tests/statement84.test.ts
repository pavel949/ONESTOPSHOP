import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parseStatement, compareCash } from '../src/domain/statement84';
const month = '2025-10',
  day = month + '-01';
const csv = 'reference,date,amount,currency\n';
test('gross cash, partial collections and a shared receipt reconcile once', async () => {
  const values = [100, -90, -30, -5, 7, 20, -20];
  const rows = await parseStatement(
    csv +
      values
        .map((x, i) => 'demo ' + i + ',' + day + ',' + x + ',USD')
        .join('\n'),
    month,
  );
  const entries = [
    'receipt',
    'payout',
    'refund',
    'cost',
    'collection',
    'sale',
    'reversal',
  ].map((category, i) => ({
    category,
    document: String(i),
    day,
    hash: createHash('sha256')
      .update('DEMO' + i)
      .digest('hex'),
    amount: values[i] * 100,
    session: 'abc',
  }));
  entries[0].amount = 7000;
  entries.push({ ...entries[0], document: 'extra', amount: 3000 });
  const result = compareCash(entries, rows, month);
  assert.deepEqual(
    [
      result.matched,
      result.net,
      result.statementNet,
      result.credits,
      result.debits,
      result.differences.length,
    ],
    [7, -1800, -1800, 12700, 14500, 0],
  );
  assert.ok(!JSON.stringify(rows).includes('demo'));
  entries.at(-1)!.session = 'xyz';
  assert.equal(
    compareCash(entries, rows, month).differences[0].issue,
    'duplicate',
  );
});
test('distinguishes missing, repeated and mismatched entries', async () => {
  const [line] = await parseStatement(csv + 'abcd,' + day + ',1.23,USD', month);
  const row = { ...line, category: 'receipt', document: 'd' };
  for (const [issue, books, bank] of [
    ['missingLedger', [], [line]],
    ['missingStatement', [row], []],
    ['date', [{ ...row, day: month + '-02' }], [line]],
    ['amount', [{ ...row, amount: -123 }], [line]],
    ['duplicate', [row], [line, { ...line, line: 3 }]],
  ] as const)
    assert.equal(
      compareCash([...books], [...bank], month).differences[0].issue,
      issue,
    );
  assert.throws(() => compareCash([], [{ ...line, line: 5 }], month));
});
test('reject malformed or ambiguous rows', async () => {
  for (const data of [
    '',
    'abcd,2025-10-32,1,USD',
    'abcd,2025-09-01,1,USD',
    'abcd,' + day + ',1,THB',
    'abcd,' + day + ',1.009,USD',
    'abcd,' + day + ',0,USD',
  ])
    await assert.rejects(parseStatement(csv + data, month));
});
