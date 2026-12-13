import assert from 'node:assert/strict';
import test from 'node:test';
import { freshBackup } from './monitorBackup.mjs';

const target = 'projects/demo-local/databases/named';
const now = Date.parse('2026-12-13T00:00:00Z');
const record = {database:target,state:'READY',snapshotTime:'2026-12-12T00:00:00.123456Z',expireTime:'2026-12-20T00:00:00Z'};
const check = (override = {}, page = {}) => freshBackup({ backups:[{...record,...override}], ...page },target,24,now);
test('ready unexpired snapshot at threshold passes', () => assert.equal(check(),true));
test('fail closed on stale, future, malformed, expired, wrong target or pending', () => {
  for (const override of [{snapshotTime:'2026-12-11T23:59:59Z'}, {snapshotTime:'2026-12-13T00:00:01Z'},
    {snapshotTime:null}, {expireTime:'2026-12-13T00:00:00Z'}, {database:target+'2'}, {state:'CREATING'}])
    assert.equal(check(override),false);
});
test('incomplete list cannot pass', () => {
  for(const page of [{nextPageToken:'next'},{unreachable:['zone']},{backups:[]}])assert.equal(check({},page),false);
});
