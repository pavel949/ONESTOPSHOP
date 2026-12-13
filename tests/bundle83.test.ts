import test from 'node:test';
import assert from 'node:assert/strict';
import type { WriteBatch } from 'firebase/firestore';
import {
  splitDiscount,
  stageBundle,
  tripQuestion,
} from '../src/domain/bundle83';
test('exact invoice totals despite rounding and minimum amounts', () => {
  for (const p of [
    [1, 2, 27],
    [20, 20, 20],
    [101, 3, 7, 1],
  ]) {
    const total = p.reduce((s, n) => s + n, 0);
    for (let d = 0; d <= total - p.length; d++) {
      const x = splitDiscount(p, d);
      assert.equal(
        x.reduce((s, n) => s + n, 0),
        d,
      );
      assert(x.every((s, i) => s >= 0 && s < p[i]));
    }
  }
  assert.throws(() => splitDiscount([1, 1], 1));
});
test('failed preparation never commits, stable ids and one batch on retry', async () => {
  const items = [
    { id: 'one', grossUsd: 10 },
    { id: 'two', grossUsd: 30 },
  ];
  let commits = 0;
  const batch = {
    commit: async () => {
      commits++;
    },
  } as WriteBatch;
  const keys: string[] = [];
  const run = async (fail: boolean) => {
    await stageBundle(batch, 'uid', items, 2, async (i, line, discount) => {
      assert.equal(line.batch, batch);
      keys.push(line.key);
      if (fail && i === 1) throw Error('availability');
      line.stage(items[i].grossUsd - discount);
    });
    await batch.commit();
  };
  await assert.rejects(run(true), /availability/);
  assert.equal(commits, 0);
  await run(false);
  assert.equal(commits, 1);
  assert.deepEqual(keys.slice(0, 2), keys.slice(2));
  assert.notEqual(keys[0], keys[1]);
  await assert.rejects(
    stageBundle(batch, 'uid', items, 2, async () => {}),
    /Missing invoice/,
  );
  await assert.rejects(
    stageBundle(batch, 'uid', items, 2, async (_, line) => line.stage(15)),
    /price changed/,
  );
});
test('concierge draft excludes other destinations, customer notes and personal data', () => {
  const items = [
    { destinationId: 'p', payload: { kind: 'stay', notes: 'secret' } },
    { destinationId: 'b', payload: { kind: 'charter' } },
  ];
  const text = tripQuestion(items, 'p', true);
  assert.match(text, /жильё/);
  assert.doesNotMatch(text, /secret|яхта/);
  assert.equal(tripQuestion(items, 'z', false), '');
});
import { tripChecklist } from '../src/domain/bundle83';
test('offline checklist is local, category-only and region-specific', () => {
  const items = ['stay', 'complex_unit', 'service', 'offering', 'charter'].map(
    (kind) => ({ destinationId: 'phuket', payload: { kind, notes: 'secret' } }),
  );
  assert.equal(tripChecklist(items, 'phuket', true).length, 4);
  assert.doesNotMatch(
    tripChecklist(items, 'phuket', false).join(' '),
    /secret/,
  );
  assert.deepEqual(tripChecklist(items, 'bali', true), []);
});
