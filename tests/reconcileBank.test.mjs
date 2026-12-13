import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { offlineCsv } from '../src/domain/offlineReport.ts';
import { reconcileBank } from '../scripts/reconcile-bank.mjs';

const row = {
  id: 'inv_A', order: 'order_a', payee: 'synthetic-owner', session: 'session_a',
  rail: 'bank_wire', state: 'held', amount: 1001, fee: 100, net: 901,
  received: '2026-01-08T00:00:00.000Z', receiptRef: 'DEMO/AB 22',
};
const bank = (...rows) => ['reference,amount,currency', ...rows].join('\r\n');
const ledger = offlineCsv([row]);
const good = bank('demo/ab22,10.01,USD');

test('matches bundled invoices using the genuine offline export, preserving gross receipts after refunds', () => {
  const csv = offlineCsv([row, { ...row, id: 'inv_B', state: 'refunded', returned: row.received, refundRef: 'refund1' },
    { ...row, id: 'cash', rail: 'manager_invoice' },
    { ...row, id: 'pending', state: 'waiting', received: '', receiptRef: '' }]);
  const report = reconcileBank('\uFEFF' + csv, bank('"demo/ab22","20.02","USD"', 'debit,-10.01,USD'));
  assert.equal(report.ok, true);
  assert.equal(report.matched, 1);
  assert.equal(report.ledgerCents, 2002);
  assert.equal(report.bankCents, 2002);
  assert.deepEqual(report.excluded, { cashRows: 1, uncollectedRows: 1, debits: 1 });
});

test('equal totals with different references do not pass', () => {
  const report = reconcileBank(ledger, bank('other,10.01,USD'));
  assert.equal(report.differenceCents, 0);
  assert.equal(report.ok, false);
  assert.deepEqual(report.issues.map(i => i.reason), ['missing_in_ledger', 'missing_in_bank']);
});

test('rejects aggregation of duplicate bank credits and identifies a one-cent discrepancy', () => {
  const duplicate = reconcileBank(ledger, bank('demo/AB22,10,USD','DEMO/AB 22,0.01,USD'));
  assert.deepEqual(duplicate.issues, [{ reason: 'duplicate_bank_reference', ledgerLines: [2], bankLines: [2, 3] }]);
  const short = reconcileBank(ledger, bank('demo/AB22,10,USD'));
  assert.equal(short.differenceCents, -1);
  assert.equal(short.issues[0].reason, 'amount_mismatch');
});

test('cannot claim success for empty inputs or unresolved rows', () => {
  assert.equal(reconcileBank(offlineCsv([]), bank()).ok, false);
  assert.equal(reconcileBank(offlineCsv([row, { ...row, id: 'bad', state: 'review' }]), good).ok, false);
});

test('fails closed for malformed, ambiguous or foreign-currency records', () => {
  for (const invalid of ['demo/ab22,10.01,THB', 'demo/ab22,10.011,USD', 'demo/ab22,1e1,USD',
    'demo/ab22,0,USD', '"demo,10.01,USD', 'demo/ab22,10.01,USD,extra', '=evil,10,USD']) {
    assert.throws(() => reconcileBank(ledger, bank(invalid)));
  }
  for (const rows of [[row, row], [row, { ...row, id: 'other', session: 'other' }],
    [row, { ...row, id: 'other', receiptRef: 'other' }], [{ ...row, net: 0 }]]) {
    assert.throws(() => reconcileBank(offlineCsv(rows), good));
  }
});

test('CLI returns 0/1/2, never writes inputs or prints raw identifiers', t => {
  const dir = mkdtempSync(join(tmpdir(), 'bank-demo-'));
  t.after(() => rmSync(dir, { recursive: true }));
  const files = ['ledger.csv','statement.csv'].map(name => join(dir, name));
  writeFileSync(files[0], ledger);
  for (const [statement, code] of [[good,0],[bank('private-ref,9,USD'),1],[bank('private-ref,bad,USD'),2]]) {
    writeFileSync(files[1], statement);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/reconcile-bank.mjs', import.meta.url)), ...files], { encoding: 'utf8' });
    assert.equal(result.status, code, result.stderr);
    assert.doesNotMatch(result.stdout + result.stderr, /private-ref|synthetic-owner|demo\/ab|inv_A|bank-demo-/i);
    assert.equal(readFileSync(files[0], 'utf8'), ledger);
    assert.equal(readFileSync(files[1], 'utf8'), statement);
  }
});

test('prior ledger schema and new partial refunds preserve the gross incoming credit',()=>{
 const previous=ledger.split('\r\n').map(line=>line.split(',').filter((_,i)=>i!==17&&i!==18).join(',')).join('\r\n');
 assert.equal(reconcileBank(previous,good).ok,true);
 const old=previous.replace('refundAmount_usd,payoutBlocked,','').replace(',"","",',',');
 assert.equal(reconcileBank(old,good).ok,true);
 const adjusted=offlineCsv([{...row,state:'queued',payoutBlocked:true,refundAmount:200,returned:row.received,refundRef:'demo-refund'}]);
 assert.equal(reconcileBank(adjusted,good).ok,true);
 assert.throws(()=>reconcileBank(adjusted.replace('"2.00"','"20.00"'),good));
});

test('supplier recovery is distinct from the original bank credit and bounded by the customer refund', () => {
  const refunded = { ...row, state: 'sent', refundAmount: 200, returned: row.received, refundRef: 'demo-refund' };
  const csv = recovery => offlineCsv([{ ...refunded, ...recovery }]);
  assert.equal(reconcileBank(csv({ recoveryAmount: 180, recoveryRef: 'supplier-1' }), good).ledgerCents, 1001);
  assert.throws(() => reconcileBank(csv({ recoveryAmount: 201, recoveryRef: 'supplier-1' }), good));
  assert.throws(() => reconcileBank(csv({ recoveryAmount: 180 }), good));
  assert.throws(() => reconcileBank(csv({ recoveryRef: 'supplier-1' }), good));
});
