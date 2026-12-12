import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLedgerProbe} from '../server/ledgerHealth';
test('concurrent readiness requests share one database check and cache its result',async()=>{
  let reads = 0;
  const ready = createLedgerProbe(async()=>{reads++; return true;});
  assert.ok((await Promise.all(Array.from({length:100}, ready))).every(Boolean));
  assert.equal(await ready(),true);
  assert.equal(reads,1);
});
test('lost enforcement, outage and timeout stop acceptance; recovery is rechecked',async()=>{
  let calls = 0;
  const ready = createLedgerProbe(async()=>{
    calls++;
    if (calls === 1) return false;
    if (calls === 2) throw new Error('offline');
    if (calls === 3) return new Promise<boolean>(()=>{});
    return true;
  },0,20);
  for (const expected of [false,false,false,true]) assert.equal(await ready(),expected);
});
