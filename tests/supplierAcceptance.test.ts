import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applicableChanges, diffUnits, parsePrice, rowsFromTable, type DiffContext } from '../src/domain/unitImport';
import { buildListingBody, type UnitListingInput } from '../src/domain/unitListing';
import type { PhysicalUnit } from '../src/types';

const unit: PhysicalUnit = {
  id: 'u_b1_A_1', buildingId: 'b1', propertyId: 'project', ownerId: 'supplier', unitCode: 'A-1',
  status: 'reserved', offers: [{ mode: 'sale', kind: 'resale', price: 100000, tenures: ['leasehold_30'] }],
};
const ctx: DiffContext = {
  existing: [unit], heldUnitIds: new Set(), buildingId: 'b1',
  buildingByLabel: { north: 'b1', south: 'b2' }, allowNew: true, updateDetails: true,
};
const initial: UnitListingInput = {
  unitCode: 'A-1', floor: 1, areaSqm: 43, bedrooms: 1, bathrooms: 1, salePrice: 125000,
  tenure: 'leasehold_30', pricePerNight: 0, pricePerMonth: 0, minStayDays: 30,
};
const build = (fields: Partial<UnitListingInput>) => buildListingBody({
  uid: 'supplier', propertyId: 'project', propertyClass: 'condo', input: {...initial, ...fields},
});

test('supplier: negative price, range, conversion note or invalid number never becomes a positive price', () => {
  for (const raw of ['-500', '(3500)', '100-250', 'USD 100 / 2', '5e5', '1,2,3', '12 34', '100 per', 'USD 120 THB', '1k2', '1.2.3', '0.2']) {
    assert.equal(parsePrice(raw), undefined, raw);
  }
});
test('supplier: valid decimal/thousands formats, currency affixes and suffixes', () => {
  for (const [raw, expected] of [['$1,234.50',1235],['1.234,50 EUR',1235],['฿12.5M',12500000],['3 000 000 THB',3000000],['1,25k',1250]] as const) {
    assert.equal(parsePrice(raw), expected, raw);
  }
});
test('supplier: invalid currency conversion and zero-rounded amounts are rejected', () => {
  for (const priceToUsd of [0, NaN, Infinity, -1, 1/35]) {
    const result = rowsFromTable([['A', '1']], {code:0, price:1}, {priceToUsd});
    assert.equal(result.rows.length, 0);
    assert.equal(result.errors.length, 1);
  }
});
test('supplier: identical codes in separate buildings stay inside the selected scope', () => {
  const existing = [unit, {...unit, id:'u_b2_A_1', buildingId:'b2'}];
  const drafts = diffUnits([{line:1,code:'B',building:'North',status:'available'},{line:2,code:'B',building:'South',status:'available'}],
    {...ctx, buildingId:undefined});
  assert.deepEqual(applicableChanges(drafts,true).map(c=>c.buildingId),['b1','b2']);
  for (const building of ['South', 'unknown']) {
    const d = diffUnits([{line:1, code:'A-1', building, status:'sold'}], {...ctx, existing});
    assert.equal(d.counts.blocked, 1);
    assert.equal(applicableChanges(d, false).length, 0);
  }
});
test('supplier: an attempted release cannot bypass the price jump guard on a held unit', () => {
  const d = diffUnits([{line:1, code:'A-1', status:'available', priceUsd:999999}], {...ctx, heldUnitIds:new Set([unit.id])});
  assert.equal(applicableChanges(d, true).length, 0);
});
test('supplier: two different codes normalizing to the same bulk ID cannot overwrite each other', () => {
  const d = diffUnits([{line:1,code:'A/1',status:'available'}, {line:2,code:'A 1',status:'available'}], {...ctx,existing:[]});
  assert.equal(applicableChanges(d,false).length, 0);
});
test('supplier: all accepted rows remain intact at the sheet limit and oversized batches fail as a whole', () => {
  for (const n of [100,1000,2000,2001,10000]) {
    const data=Array.from({length:n},(_,i)=>['C'+i,'10000','reserved']);
    const result=rowsFromTable(data, {code:0,price:1,status:2});
    assert.equal(result.rows.length,n<=2000?n:0);
    assert.deepEqual(result.errors,n<=2000?[]:['too_many_rows']);
  }
});
test('listing: invalid amount cannot silently delete one of several offers', () => {
  for (const value of [-1, NaN, Infinity, 0.4]) assert.equal(build({salePrice:value, pricePerMonth:300}).body,undefined);
});
test('listing: range and numeric validation match the Firestore model', () => {
  for(const input of [{areaSqm:Infinity},{areaSqm:100001},{floor:NaN},{bedrooms:51},{bathrooms:-1},{pricePerMonth:500,minStayDays:NaN}]) {
    assert.equal(build(input).body,undefined);
  }
});
test('listing: editing rent and removing sale resubmits the same ID for moderation', () => {
  const original=build({pricePerMonth:900}).body!;
  const edited=build({pricePerMonth:1000,salePrice:0}).body!;
  assert.equal(original.offers.length,2);
  assert.equal(edited.id,original.id);
  assert.equal(edited.approvalStatus,'pending');
  assert.deepEqual(edited.offers,[{mode:'rent',minStayDays:30,pricePerMonth:1000}]);
});
