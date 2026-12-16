import test from 'node:test';
import assert from 'node:assert/strict';
import { regionalNightlyProblem } from '../server/regionalStay';
import { defaultPolicy } from '../src/domain/destinationPolicy';
import { destinationDay } from '../src/domain/destinationClock';

test('unreviewed or unsourced minimum never overrides the listing',()=>{
  const policy = defaultPolicy('phuket');
  policy.str.minimumNights = 30;
  assert.equal(regionalNightlyProblem(undefined, 1), null);
  assert.equal(regionalNightlyProblem(policy, 1), null);
  policy.str.status = 'restricted';
  assert.equal(regionalNightlyProblem(policy, 1), null);
  policy.str.source = 'https://example.test/authority';
  for (const n of [1,27,28,29]) assert.equal(regionalNightlyProblem(policy,n),'Below destination minimum stay');
  assert.equal(regionalNightlyProblem(policy,30),null);
  policy.str.minimumNights = null;
  assert.equal(regionalNightlyProblem(policy,1),null);
  policy.str.status = 'prohibited';
  assert.match(regionalNightlyProblem(policy,1)!,/prohibited/);
  assert.equal(regionalNightlyProblem(policy,31),null);
});

test('seed cities use local dates on opposite sides of midnight',()=>{
  const now = new Date('2026-01-01T16:30:00Z');
  assert.equal(destinationDay('phuket',now),'2026-01-01');
  assert.equal(destinationDay('chiang_mai',now),'2026-01-01');
  assert.equal(destinationDay('bali',now),'2026-01-02');
});
