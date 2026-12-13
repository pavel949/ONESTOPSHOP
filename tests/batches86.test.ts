import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  supplierHeaders,
  planSupplierImport,
  supplierBatch,
} from '../src/domain/supplierImport';
const scope = {
  uid: 'operator',
  destinationId: 'phuket',
  listings: [],
  verticals: [],
};
const file = (n: number) =>
  [
    supplierHeaders.service,
    ...Array.from(
      { length: n },
      (_, i) => 'Cleaning ' + i + ',cleaning,25,per_visit,Home cleaning',
    ),
  ].join('\n');
test('1000 rows in ten separately reviewed batches, stable unique IDs', async () => {
  const plan = await planSupplierImport('service', file(1000), scope, true);
  assert.equal(plan.errors.length, 0);
  const ids = [];
  while (plan.rows.length) {
    const batch = supplierBatch(plan);
    assert.equal(batch.rows.length, 100);
    ids.push(...batch.rows.map((x) => x.listing.id));
    plan.rows = plan.rows.slice(100);
  }
  assert.equal(new Set(ids).size, 1000);
});
test('reject cross-batch duplicate and oversize before first write', async () => {
  for (const raw of [
    file(1001),
    file(101) + '\nCleaning 0,cleaning,35,per_visit,Duplicate',
  ]) {
    const p = await planSupplierImport('service', raw, scope, true);
    assert.throws(() => supplierBatch(p));
  }
});
