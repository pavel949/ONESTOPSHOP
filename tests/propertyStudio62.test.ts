import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextStudioCode, invalidStudioUnit, isListingPhoto, propertyDraftKey, removeCalendarUnit } from '../src/domain/propertyStudio';

const unit = {
  name: 'Room A', unitCode: 'A1', bedrooms: 1, bathrooms: 1, viewType: 'Sea', areaSqm: 35, pricePerNight: 0,
  pricePerMonth: 600, salePrice: 0, availableCount: 1,
};

test('property drafts require identity and are isolated by user, destination and role', () => {
  assert.equal(propertyDraftKey(undefined, 'phuket', false), '');
  const key = propertyDraftKey('alice', 'phuket', false);
  assert.notEqual(key, propertyDraftKey('bob', 'phuket', false));
  assert.notEqual(key, propertyDraftKey('alice', 'bali', false));
  assert.notEqual(key, propertyDraftKey('alice', 'phuket', true));
});

test('monthly quote cannot become a free sale or a nightly listing', () => {
  assert.equal(invalidStudioUnit([unit], false, true, false), -1);
  assert.equal(invalidStudioUnit([unit], false, true, true), 0);
  assert.equal(invalidStudioUnit([unit], true, true, false), 0);
  for (const pricePerMonth of [0, -1, Infinity, NaN, 2000001]) {
    assert.equal(invalidStudioUnit([{...unit, pricePerMonth}], false, true, false), 0);
  }
});

test('adding or copying homes after a deletion keeps codes unique within the storage limit', () => {
  assert.equal(nextStudioCode([{unitCode:'U-1'},{unitCode:' u-3 '}]), 'U-4');
  assert.equal(nextStudioCode([{unitCode:'A1-2'}], 'A1'), 'A1-3');
  assert.equal(nextStudioCode([], 'X'.repeat(32)), 'X'.repeat(30)+'-1');
  assert.equal(invalidStudioUnit([unit, {...unit, building:' '}], false, true, false), 1);
  assert.equal(invalidStudioUnit([{...unit, unitCode:'A'.repeat(33)}], false, true, false), 0);
  assert.equal(invalidStudioUnit([{...unit, building:'B'.repeat(65)}], false, true, false), 0);
});

test('inventory respects building codes and zero availability', () => {
  assert.equal(invalidStudioUnit([unit, {...unit, unitCode: ' a1 '}], false, true, false), 1);
  assert.equal(invalidStudioUnit([unit, {...unit, availableCount: 0, building:'B'}], false, true, false), -1);
  for (const availableCount of [0.1, -1, 5001]) {
    assert.equal(invalidStudioUnit([{...unit, availableCount}], false, true, false), 0);
  }
});

test('removing a draft unit keeps overrides on intended remaining unit and preserves permanent IDs', () => {
  const date = {startDate:'2030-01-01',endDate:'2030-01-02',blocked:true};
  const result = removeCalendarUnit([{}, {id:'existing'}, {}], 0, [
    {...date,id:'a'}, {...date,id:'b',unitId:'unit_0'}, {...date,id:'c',unitId:'existing'}, {...date,id:'d',unitId:'unit_2'}
  ]);
  assert.deepEqual(result.map(x => [x.id,x.unitId]), [['a',undefined],['c','existing'],['d','unit_1']]);
});

test('property media requires HTTPS links without credentials', () => {
  assert.equal(isListingPhoto('https://example.test/image.jpg'), true);
  for (const value of ['http://example.test', 'https://', 'https://owner:x@example.test', 'local://placeholder']) {
    assert.equal(isListingPhoto(value), false);
  }
});

import { checkedCoordinates, studioLocation } from '../src/domain/propertyStudio';
test('empty locations stay off the map and partial or invalid pins cannot be published', () => {
  assert.equal(studioLocation(NaN, NaN), undefined);
  assert.equal(studioLocation(NaN, 99), null);
  for (const point of [{lat:91,lng:99},{lat:0,lng:0},{lat:1,lng:181},{lat:NaN,lng:12}]) {
    assert.equal(studioLocation(point.lat,point.lng), null);
    assert.throws(()=>checkedCoordinates(point));
  }
  for (const point of [{lat:0,lng:99},{lat:-8.65,lng:0},{lat:7.990123,lng:98.288882}]) {
    assert.deepEqual(checkedCoordinates(point),point);
    assert.deepEqual(studioLocation(point.lat,point.lng),point);
  }
});

test('mixed rental portfolios allow rent-only rows without making a free sale',()=>{
 const paid={...unit,unitCode:'A2',salePrice:125000}
 assert.equal(invalidStudioUnit([unit,paid],false,true,true,true),-1)
 assert.equal(invalidStudioUnit([unit],false,false,true,true),0)
 for(const salePrice of [-1,Infinity,NaN,500000001])assert.equal(invalidStudioUnit([{...unit,salePrice}],false,true,true,true),0)
 for(const maxGuests of [0,1.5,101])assert.equal(invalidStudioUnit([{...unit,maxGuests}],false,true,false),0)
})

import {propertyDistrictChoices,propertyDistrict,eligiblePropertyParent,duplicatePropertyIdentity} from '../src/domain/propertyStudio';
test('property districts are configured, canonical, and destination-specific',()=>{
 const list=propertyDistrictChoices('phuket',['Bang Tao','QA custom','Nai Yang']);
 assert.ok(list.includes('Bangtao')&&list.includes('QA custom')&&list.includes('Nai Yang'));
 assert.equal(list.filter(x=>x==='Bangtao').length,1);
 assert.equal(propertyDistrict('Банг Тао',list),'Bangtao');
 assert.equal(propertyDistrict('wrong',list),'');
 assert.equal(propertyDistrict('Legacy district',list,'Legacy district'),'Legacy district');
 const bali=propertyDistrictChoices('bali',['Ubud']);assert.deepEqual(bali,['Ubud']);assert.equal(propertyDistrict('Kata',bali),'');
 const p={id:'p1',destinationId:'phuket',approvalStatus:'approved',propertyCode:'A-001',title:'Existing',area:'Kata',listingScope:'portfolio_in_project'};
 assert.equal(eligiblePropertyParent(p,'bali'),false);assert.equal(eligiblePropertyParent(p,'phuket'),true);
 assert.equal(eligiblePropertyParent({...p,listingScope:'standalone'},'phuket'),false);
 assert.equal(duplicatePropertyIdentity([p],'phuket','a-001','Elsewhere','Bangtao','standalone')?.id,'p1');
 assert.equal(duplicatePropertyIdentity([p],'phuket','NEW','Existing','Ката','portfolio_in_project')?.id,'p1');
 assert.equal(duplicatePropertyIdentity([p],'bali','a-001','Existing','Kata','portfolio_in_project'),undefined);
});

import {propertyAmenityChoices,propertyClassChoices} from '../src/domain/propertyStudio';
test('property registry options respect intentional emptiness and preserve selected legacy values',()=>{
 assert.deepEqual(propertyAmenityChoices(['Pool','Garden'],['Old default'],['Legacy']),['Pool','Garden','Legacy']);
 assert.deepEqual(propertyAmenityChoices([],['Old default'],['Legacy']),['Legacy']);
 assert.deepEqual(propertyAmenityChoices(undefined,['Default'],['Default','Legacy']),['Default','Legacy']);
 assert.deepEqual(propertyClassChoices([],'old_class').map(x=>x.id),['hotel','condo','villa','resort','old_class']);
 assert.equal(propertyClassChoices([{id:'villa',labelEn:'Configured villa',labelRu:'Новая вилла'}],'villa').find(x=>x.id==='villa')?.labelEn,'Configured villa');
 assert.ok(propertyClassChoices(undefined,'condo').some(x=>x.id==='land'));
});
