import {test} from 'node:test';
import assert from 'node:assert/strict';
import {catalogHandoff, publicCatalog} from '../src/domain/catalogIntake';
import {planSupplierImport, supplierHeaders} from '../src/domain/supplierImport';
import type {CatalogVertical} from '../src/types';

const scope={uid:'supplier',destinationId:'phuket',listings:[],verticals:[{id:'sea',group:'experiences',subcategories:['Kayak'],isActive:true} as CatalogVertical]};
const csv=supplierHeaders.service+'\nЯхта,driver,20,per_hour,Transfer';

test('labelled catalogues cannot change field meanings or silently discard data',()=>{
 const source='Название: Яхта\nРайон: Ката\nОписание: День в море';
 for(const entries of [[{title:'Яхта'}],[{title:'Ката',area:'Яхта',description:'День в море'}]]) assert.deepEqual(catalogHandoff(source,entries,true),[]);
 assert.deepEqual(catalogHandoff(source+'\nArea: Layan',undefined,false),[]);
 assert.equal(catalogHandoff(source,[{title:'Яхта',area:'Ката',description:'День в море'}],true).length,1);
});
test('public text and supplier import reject private fields and broken encoding',async()=>{
 for(const text of ['mail＠example.test','паспорт № A12','www.example.test','+66 812345678','A\uFFFD']) {
  assert.ok(!publicCatalog(text),text);
  const p=await planSupplierImport('service',csv.replace('Transfer',text),scope);
  assert.deepEqual(p.errors,[{line:2,reason:'private'}]);
 }
 const tour=supplierHeaders.experience+'\nSunset,sea,Kayak,Kata,25,per_person,2h,5,contact@example.test';
 assert.deepEqual((await planSupplierImport('experience',tour,scope)).errors,[{line:2,reason:'private'}]);
});
test('catalog intake blocks phone contacts written in local and mixed numeral systems',async()=>{
 const valid='Title: รถรับส่ง\nArea: ภูเก็ต\nDescription: ที่นั่ง ๔ คน';
 assert.ok(publicCatalog(valid));
 assert.equal(catalogHandoff(valid,undefined,true).length,1);
 for(const phone of ['๐๘๑-๒๓๔-๕๖๗๘','٠٨١ ٢٣٤ ٥٦٧٨','๐8๑2๓4๕6๗8']) {
  const source='Title: Taxi\nDescription: ติดต่อ '+phone;
  assert.ok(!publicCatalog(source),phone);
  assert.deepEqual(catalogHandoff(source,undefined,true),[]);
  assert.deepEqual((await planSupplierImport('service',csv.replace('Transfer','Contact '+phone),scope)).errors,[{line:2,reason:'private'}]);
 }
});
test('supplier deduplication is stable for hidden spaces and isolated by destination and owner',async()=>{
 const next=csv.replace('Яхта','ях\u200bТА');
 const first=await planSupplierImport('service',csv,scope);
 const second=await planSupplierImport('service',next,scope);
 assert.equal(first.rows[0].listing.id,second.rows[0].listing.id);
 const saved={...scope,listings:[first.rows[0].listing]};
 assert.equal((await planSupplierImport('service',next,saved)).errors[0].reason,'duplicate');
 for(const other of [{uid:'another'},{destinationId:'krabi'}])assert.equal((await planSupplierImport('service',next,{...saved,...other})).rows.length,1);
 assert.deepEqual(catalogHandoff('Title: Яхта\n---\nTitle: Я\u200bхта',undefined,false),[]);
});
