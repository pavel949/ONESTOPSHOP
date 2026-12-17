import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditSnapshot,schemaDrift} from '../scripts/audit-inventory.mjs';

const path='properties/p';
function property(extra={}){
  return {id:'p',title:'Property',ownerId:'owner',destinationId:'phuket',approvalStatus:'approved',image:'https://example.test/photo',dealModes:['rent_long'],minPricePerNight:0,minPricePerMonth:100,minSalePrice:0,unitSummaries:[],...extra};
}
const physical=(id,extra={})=>({id,propertyId:'p',ownerId:'owner',unitCode:'B-304',status:'available',offers:[],...extra});
const vertical={id:'restaurants',isActive:true,group:'experiences',subcategories:['Thai cuisine'],attributeSchema:[]};
const offer={id:'e',destinationId:'phuket',ownerId:'owner',title:'Dinner',approvalStatus:'approved',image:'https://example.test/photo',verticalId:'restaurants',subcategory:'Thai cuisine',pricingUnit:'per_person',capacity:4,priceAmount:50,customAttributes:{}};
function run(documents,completeCollections=[]){
  return auditSnapshot({documents:{'destinations/phuket':{id:'phuket'},...documents},completeCollections});
}
const has=(report,code)=>report.findings.some(x=>x.code===code);
test('blueprint comparison covers eight inventory models and detects simulated drift',()=>{
  const report=schemaDrift(readFileSync(new URL('../src/types.ts',import.meta.url),'utf8'),JSON.parse(readFileSync(new URL('../firebase-blueprint.json',import.meta.url),'utf8')));
  assert.equal(report.length,8);
  const types=readFileSync(new URL('../src/types.ts',import.meta.url),'utf8');
  const blueprint=JSON.parse(readFileSync(new URL('../firebase-blueprint.json',import.meta.url),'utf8'));
  delete blueprint.entities.PropertyUnit.properties.id;
  blueprint.entities.PropertyUnit.required=blueprint.entities.PropertyUnit.required.filter(x=>x!=='id');
  const d=schemaDrift(types,blueprint).find(x=>x.entity==='PropertyUnit');
  assert.ok(d.missingFromBlueprint.includes('id'));
  assert.ok(d.requiredOnlyInType.includes('id'));
});
test('clean scoped record and an empty complete collection do not fabricate errors',()=>{
  const r=run({[path]:property(),'catalogVerticals/restaurants':vertical,'catalogOfferings/e':offer},['destinations','properties','catalogVerticals','catalogOfferings']);
  assert.equal(r.counts.error,0);
  assert.ok(r.uncheckedCollections.includes('properties/p/units'));
});
test('unknown references differ from missing references in complete data',()=>{
  const d={'catalogOfferings/e':offer};
  assert.ok(has(run(d),'UNVERIFIED_REFERENCE'));
  assert.ok(has(run(d,['catalogVerticals']),'UNKNOWN_VERTICAL'));
});
test('category, pricing unit, capacity and numeric consistency are checked',()=>{
  const r=run({'catalogVerticals/restaurants':vertical,'catalogOfferings/e':{...offer,subcategory:'Unknown',pricingUnit:'monthly',capacity:2.5,priceAmount:-5}});
  for(const c of ['UNKNOWN_SUBCATEGORY','PRICING_UNIT','CAPACITY','INVALID_AMOUNT'])assert.ok(has(r,c),c);
});
test('physical identity normalizes whitespace, Unicode and case; seller pointer is checked',()=>{
  const r=run({[path]:property(),[path+'/units/a']:physical('a'),[path+'/units/b']:physical('b',{unitCode:' ｂ- 304 '}),
    [path+'/listings/c']:{...physical('c',{unitCode:'C-304'}),approvalStatus:'approved',physicalUnitId:'a'}});
  assert.ok(has(r,'DUPLICATE_PHYSICAL_UNIT'));assert.ok(has(r,'PHYSICAL_IDENTITY'));
});
test('malformed nested offers and derived minimum are detected',()=>{
  const r=run({[path]:property(),[path+'/units/a']:physical('a',{offers:[{mode:'rent',minStayDays:2,pricePerNight:30},'invalid',{mode:'sale',kind:'new',price:-3,tenures:[]}],minRentStayDays:30})});
  for(const c of ['INVALID_OFFER','INVALID_SALE_OFFER','RENT_MIN_MISMATCH','SHORT_STAY_REVIEW'])assert.ok(has(r,c),c);
});
test('partner mismatches and double price representation are flagged',()=>{
  const r=run({'partnerAccounts/pa':{id:'pa',userId:'different',destinationId:'phuket',track:'experience_operator',status:'pending'},
    'serviceProviders/s':{id:'s',name:'Cleaning',ownerId:'owner',destinationId:'phuket',approvalStatus:'approved',partnerId:'pa',category:'cleaning',priceAmount:42,priceRate:'$99 / Visit',image:'https://example.test/photo'}});
  for(const c of ['PARTNER_SCOPE','PARTNER_TRACK','PARTNER_INACTIVE','RATE_LABEL_MISMATCH'])assert.ok(has(r,c),c);
});
test('unsupported sidecars are explicit; omitted data is not certified',()=>{
  const r=run({'platformRegistries/yachts_phuket':{id:'yachts_phuket'}});
  assert.equal(r.documentsSupplied,2);assert.equal(r.documentsInspected,1);
  assert.deepEqual(r.unsupportedPaths,['platformRegistries/yachts_phuket']);
});
