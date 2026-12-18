import assert from 'node:assert/strict';
import { test } from 'node:test';
import { performance } from 'node:perf_hooks';
import {
  applicableChanges, availabilityStamp, autoMapColumns, diffUnits, importBatches, parseDelimited,
  prepareImportRows, parsePastedUnitTable, IMPORT_PASTE_MAX_CHARS, rowsFromTable, IMPORT_MAX_ROWS, IMPORT_FILE_MAX_ROWS, type DiffContext,
} from '../src/domain/unitImport';
import type { PhysicalUnit } from '../src/types';

const ctx: DiffContext = { allowNew: true, updateDetails: false, heldUnitIds: new Set(), existing: [] };
const raw = (n: number) => Array.from({length:n}, (_, i) => ['C'+i, 'sold', '120000']);
const cols = { code: 0, status: 1, price: 2 };
const existingUnit = (i: number): PhysicalUnit => ({
  id: 'u_' + i, unitCode: 'C'+i, status: 'available', offers: [], name: 'C'+i, propertyId: 'demo', ownerId: 'supplier',
});

for (const n of [100, 1000, 2000, 2001, 10000]) {
  test('full CSV preflight and existing inventory reconciliation: ' + n, () => {
    const csv = 'code,status,price\n' + raw(n).map(r => r.join(',')).join('\n');
    const existing = Array.from({length:n}, (_, i) => existingUnit(i));
    const start = performance.now();
    const [header, ...data] = parseDelimited(csv);
    const parsed = prepareImportRows(data, autoMapColumns(header));
    const split = performance.now();
    const diff = diffUnits(parsed.rows, { ...ctx, existing });
    const batches = importBatches(diff);
    const elapsed = performance.now();
    console.log(JSON.stringify({ rows:n, bytes:Buffer.byteLength(csv), parseMs:+(split-start).toFixed(2),
      compareAndBatchMs:+(elapsed-split).toFixed(2), batches:batches.map(b=>b.changes.length) }));
    assert.deepEqual(parsed.errors, []);
    assert.equal(batches.length, Math.ceil(n/IMPORT_MAX_ROWS));
    assert.ok(batches.every(b => b.changes.length <= IMPORT_MAX_ROWS && !b.missing.length));
    const changes = batches.flatMap(b => applicableChanges(b, true));
    assert.equal(changes.length, n);
    assert.deepEqual(changes.map(c=>c.unitId), existing.map(u=>u.id));
    assert.ok(changes.every((c,i)=>c.line === i+1 && c.statusTo === 'sold' && c.newPriceUsd === 120000));
    if (n > IMPORT_MAX_ROWS) assert.deepEqual(rowsFromTable(data,cols).errors,['too_many_rows']);
  });
}

test('validation crosses batch boundaries and refuses partial output', () => {
  const data = raw(10000);
  data[2000][0] = 'c0';
  data[9999][2] = '-100';
  const result = prepareImportRows(data, cols);
  assert.equal(result.rows.length, 0);
  assert.match(result.errors[0], /row 2001: duplicate/);
  assert.match(result.errors[1], /row 10000: price/);
  assert.deepEqual(prepareImportRows(raw(IMPORT_FILE_MAX_ROWS + 1),cols),{rows:[],errors:['file_row_limit']});
});

test('identity collisions spanning two approvals block both rows; held units and file-level missing are retained', () => {
  const data = raw(2004);
  data[0][0] = 'A/1';
  data[2000][0] = 'A 1';
  data[2001] = ['c1','sold','150000','North'];
  data[2002][1] = 'available';
  data[2003][2] = '200000';
  const { rows, errors } = prepareImportRows(data, {...cols,building:3});
  assert.deepEqual(errors, []);
  const existing: PhysicalUnit[] = [
    {...existingUnit(1), buildingId:'tower'},
    {...existingUnit(2002), status:'reserved'},
    {...existingUnit(2003), offers:[{mode:'sale',price:100000,kind:'new',tenures:['freehold']}]},
    existingUnit(8888),
  ];
  const batches = importBatches(diffUnits(rows, {...ctx,existing,buildingByLabel:{north:'tower'},heldUnitIds:new Set(['u_2002'])}));
  assert.deepEqual(batches.map(b=>b.counts.missing), [1,0]);
  assert.equal(batches[0].counts.blocked, 2);
  assert.equal(batches[1].counts.blocked, 3);
  assert.equal(applicableChanges(batches[1], true).length, 0);
  assert.equal(applicableChanges(batches[1], false).length, 1);
});

test('blank and explicit building aliases cannot create duplicate new units with different case', () => {
  const changes = diffUnits([{line:1, code:'ABC', status:'available'}, {line:2001, code:'abc', building:'Tower', status:'available'}],
    {...ctx,buildingId:'north',buildingByLabel:{tower:'north'}});
  assert.equal(changes.counts.blocked, 2);
  assert.deepEqual(applicableChanges(changes, false), []);
});

test('CSV records are split only after parsing quoted newlines; broken quoting cannot swallow later records', () => {
  const text = 'code,view\nA,"garden\nview"\nB,sea';
  assert.deepEqual(parseDelimited(text), [['code','view'],['A','garden\nview'],['B','sea']]);
  assert.throws(() => parseDelimited(text.replace('view"', 'view')), /unterminated_quote/);
});

import {editImportCell} from '../src/domain/unitImport'
test('correction preserves source, clears conflicts and prevents reused mappings',()=>{
 const data=[['title'],['code','status'],['A','sold'],[' a ','sold']]
 const mapping={code:0,status:1}
 assert.match(prepareImportRows(data.slice(2),mapping).errors[0],/row 2: duplicate.*row 1/)
 const corrected=editImportCell(data,1,2,0,'B')
 assert.equal(data[3][0],' a ')
 assert.equal(prepareImportRows(corrected.slice(2),mapping).rows.length,2)
 assert.throws(()=>editImportCell(data,1,0,0,'X'))
 assert.deepEqual(prepareImportRows(data.slice(2),{code:0,price:0}).errors,['duplicate_mapping'])
})

test('a new unit without a supplied availability status is not treated as available', () => {
  const diff = diffUnits([{line:1, code:'B102', priceUsd:120000}], ctx);
  assert.equal(diff.changes[0].kind, 'blocked');
  assert.equal(diff.changes[0].note, 'missing_status');
  assert.deepEqual(applicableChanges(diff, false), []);
});

test('import matches the same canonical unit code as the physical registry', () => {
  const existing = [{...existingUnit(1), unitCode:'Ａ 101'}];
  const diff = diffUnits([{line:1, code:'a101', status:'sold'}], {...ctx,existing});
  assert.equal(diff.counts.new, 0);
  assert.equal(diff.changes[0].unitId, existing[0].id);
  assert.equal(diff.changes[0].patch?.status, 'sold');
  assert.match(prepareImportRows([['Ａ 101','sold'],['a101','available']], {code:0,status:1}).errors[0], /duplicate/);
});

test('a price-only or detail-only import never refreshes availability; explicit unchanged status does', () => {
  const existing = [existingUnit(1)];
  const today = '2026-12-18';
  const price = diffUnits([{line:1, code:'C1', priceUsd:120000}], {...ctx,existing}).changes[0];
  assert.equal(price.kind, 'price');
  assert.deepEqual(availabilityStamp(price, today), {});
  const details = diffUnits([{line:1, code:'C1', floor:5}], {...ctx,existing, updateDetails:true}).changes[0];
  assert.deepEqual(availabilityStamp(details, today), {});
  const unchanged = diffUnits([{line:1, code:'C1', status:'available'}], {...ctx,existing}).changes[0];
  assert.equal(unchanged.kind, 'unchanged');
  assert.deepEqual(availabilityStamp(unchanged, today), {syncedAt:today});
  const noStatus = diffUnits([{line:1, code:'C1'}], {...ctx,existing}).changes[0];
  assert.deepEqual(availabilityStamp(noStatus, today), {});
});

test('pasted partner tables go through the same preview without guessing status or publishing', () => {
  const rows = parsePastedUnitTable('unit\tstatus\tprice\nA101\tavailable\t120000\nA102\t\t150000');
  const parsed = prepareImportRows(rows.slice(1), autoMapColumns(rows[0]));
  assert.deepEqual(parsed.errors, []);
  const diff = diffUnits(parsed.rows, ctx);
  assert.equal(diff.changes[0].kind, 'new');
  assert.equal(diff.changes[1].note, 'missing_status');
  assert.throws(() => parsePastedUnitTable('A101 is free, contact owner'), /paste_table_required/);
  assert.throws(() => parsePastedUnitTable('a'.repeat(IMPORT_PASTE_MAX_CHARS+1)), /paste_too_large/);
});
