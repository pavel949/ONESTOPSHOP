import test from 'node:test';
import assert from 'node:assert/strict';
import { projectCatalogueHub } from '../server/catalogueHubProjection.mjs';
const O=['ID услуги','ID поставщика','Направление','Название EN','Название RU']; O[14]='ID коммерческих условий'; O[20]='Статус'; O[23]='Версия';
const T=['ID тарифа','ID услуги','Вариант EN','Вариант RU','Цена','Валюта','Единица','Нетто-тариф'];
const C=['ID условий','ID поставщика','Область действия','Комиссия %','Статус комиссии'];
function fixture(){
 const r=['SUP-01-S01','SUP-01','Tours','Boat','Катер']; r[14]='SUP-01-C01';r[16]='https://mail.google.com/private';r[20]='Pending';r[21]='Ask host@example.test';r[23]='1';
 return {valueRanges:[{values:[O,r]},{values:[T,['SUP-01-S01-T1',r[0],'Tour','','','THB','per boat','1200']]},{values:[C,['SUP-01-C01','SUP-01','offer',0,'None','']] }]};
}
test('preserves incomplete drafts, explicit zero, original unit and net',()=>{
 const [d]=projectCatalogueHub(fixture()); assert.equal(d.id,'SUP-01-S01'); assert.equal(d.version,1); assert.equal(d.reviewStatus,'Pending');
 assert.equal(d.tariffs[0].price,null); assert.equal(d.tariffs[0].net,1200);assert.equal(d.tariffs[0].currency,'THB'); assert.equal(d.tariffs[0].unit,'per boat');
 assert.equal(d.commission.rate,0);assert.doesNotMatch(JSON.stringify(d),/mail.google|example.test/);
});
test('fails closed on missing header, foreign agreement or orphan tariff',()=>{
 const a=fixture();a.valueRanges[1].values[1][1]='UNKNOWN';assert.throws(()=>projectCatalogueHub(a),/orphan/);
 const b=fixture();b.valueRanges[2].values[1][1]='OTHER';assert.throws(()=>projectCatalogueHub(b),/identity/);
 const c=fixture();c.valueRanges.pop();assert.throws(()=>projectCatalogueHub(c),/schema/);
});
test('refuses duplicate IDs and returns a valid empty set only with all headers',()=>{
 const a=fixture();a.valueRanges[0].values.push(a.valueRanges[0].values[1]);assert.throws(()=>projectCatalogueHub(a),/identity/);
 assert.deepEqual(projectCatalogueHub({valueRanges:[{values:[O]},{values:[T]},{values:[C]}]}),[]);
});

import { makeCatalogueHubHandler } from '../server/catalogueHubHandler.mjs';
function http({uid,admin=true,fail=false}={}){
 const state={readerCalls:0,headers:{},status:200,body:null};
 const res={set:(k,v)=>state.headers[k]=v,sendStatus:n=>state.status=n,status:n=>{state.status=n;return res},json:x=>state.body=x};
 const h=makeCatalogueHubHandler({
   requireUser:async()=>uid?{uid}:null,
   isAdmin:async()=>admin,
   ownerUids:()=>['explicit-owner'],
   readOffers:async()=>{state.readerCalls++;if(fail)throw Error('Private Google error');return projectCatalogueHub(fixture())}
 });
 return h({},res).then(()=>state);
}
test('no sheet read for missing or expired session',async()=>{
 const r=await http();assert.equal(r.status,401);assert.equal(r.readerCalls,0);assert.equal(r.headers['Cache-Control'],'private, no-store');
});
test('no sheet read for supplier, unlisted admin or revoked platform admin',async()=>{
 for (const p of [{uid:'supplier',admin:false},{uid:'other-platform-admin'},{uid:'explicit-owner',admin:false}]){
   const r=await http(p);assert.equal(r.status,403);assert.equal(r.readerCalls,0);
 }
});
test('authorized global admin sees row; upstream errors return only stable error code',async()=>{
 const r=await http({uid:'explicit-owner'});assert.equal(r.status,200);assert.equal(r.body.offers[0].id,'SUP-01-S01');assert.equal(r.readerCalls,1);
 const e=await http({uid:'explicit-owner',fail:true});assert.equal(e.status,503);assert.deepEqual(e.body,{code:'catalogue_source_unavailable'});
});
