import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planSupplierImport,
  serviceAreaHeader,
  supplierHeaders,
} from '../src/domain/supplierImport';
import { catalogCsv, catalogHandoff } from '../src/domain/catalogIntake';

const source =
  'Title: Bouquet\nArea: Kata\nDescription: Red roses\n---\nНазвание: Авто\nРайон: Rawai';
const a = { title: 'Bouquet', area: 'Kata', description: 'Red roses' };
const b = { title: 'Авто', area: 'Rawai' };

test('catalogue accepts complete templates and reordered AI excerpts, discards untrusted fields', () => {
  assert.deepEqual(catalogHandoff(source, undefined, true), [a, b]);
  assert.deepEqual(
    catalogHandoff(
      source,
      [b, { ...a, price: 1, approvalStatus: 'approved' }],
      false,
    ),
    [b, a],
  );
});
test('incomplete or mixed records do not reach the listing or CSV', () => {
  assert.deepEqual(catalogHandoff(source, [a], false), []);
  assert.deepEqual(
    catalogHandoff(source, [{ ...a, area: b.area }, b], true),
    [],
  );
  assert.deepEqual(
    catalogHandoff(source.replace('---', ''), undefined, false),
    [],
  );
  assert.deepEqual(
    catalogHandoff(source.replace('Авто', 'BOUQUET'), undefined, true),
    [],
  );
  const long = 'Title: Yacht\nDescription: ' + 'x'.repeat(1501);
  assert.deepEqual(catalogHandoff(long, undefined, true), []);
  assert.equal(catalogHandoff(long, undefined, false).length, 1);
});
test('service area survives catalogue → CSV → supplier plan, legacy CSV remains valid', async () => {
  const scope = {
    uid: 'supplier71',
    destinationId: 'phuket',
    listings: [],
    verticals: [],
  };
  const csv = catalogCsv(
    'service',
    [{ ...a, area: 'Kata, Phuket' }],
    true,
  ).replace('"","",""', '"household","25","per_visit"');
  const plan = await planSupplierImport(
    'service',
    serviceAreaHeader + '\n' + csv,
    scope,
  );
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.rows[0].listing.area, 'Kata, Phuket');
  assert.equal(plan.rows[0].listing.approvalStatus, 'pending');
  assert.equal(
    (
      await planSupplierImport(
        'service',
        serviceAreaHeader + '\n' + csv.replace('Kata, Phuket', 'x'.repeat(81)),
        scope,
      )
    ).errors[0].reason,
    'service',
  );
  const legacy = await planSupplierImport(
    'service',
    supplierHeaders.service + '\nBouquet,household,25,per_visit,Red roses',
    scope,
  );
  assert.deepEqual(legacy.errors, []);
  assert.equal(legacy.rows[0].listing.area, undefined);
});
