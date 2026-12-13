import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchesEntry, workQueue } from '../src/domain/manualDesk';

test('blocked payouts never appear as ready', () => {
  assert.equal(workQueue({state:'queued',payoutBlocked:true}), 'review');
  assert.equal(workQueue({state:'queued'}), 'pay');
  assert.equal(workQueue({state:'waiting'}), 'collect');
  assert.equal(workQueue({state:'held'}), 'held');
  for (const state of ['disputed','review']) assert.equal(workQueue({state}), 'review');
  for (const state of ['cancelled','refunded','sent','closed']) assert.equal(workQueue({state}), 'archive');
});

test('finds settlement references independently of case and surrounding spaces', () => {
  const row = {id:'I1',order:'O1',session:'S1',payee:'P1',state:'waiting',
    receiptRef:'AB12', refundRef:'BC23', recoveryRef:'CD34', disbursementId:'DE45'};
  for (const key of [' ab12 ', 'BC23','cd34','de45','ждём','o1','s1','p1','i1',''])
    assert.ok(matchesEntry(row,'Ждём оплату',key));
  assert.equal(matchesEntry(row,'Ждём оплату','other'),false);
});
