import test from 'node:test';
import assert from 'node:assert/strict';
import {createCrmSnapshotLoader,createSheetsCrmReader,planCrmReceipt,CRM_TABLES} from './catalogue-crm-loader.mjs';
import {createCatalogueIngress,draftKey} from './catalogue-ingress.mjs';
import {createCatalogueReview} from './catalogue-review.mjs';
import {syntheticCrmTables,syntheticRef,syntheticPolicy} from './catalogue-crm-fixture.mjs';
import {syntheticVerification} from './catalogue-verification-fixture.mjs';
const loader=(tables=syntheticCrmTables())=>createCrmSnapshotLoader({readTables:async()=>structuredClone(tables),resolveCategory:syntheticPolicy});
test('full CRM joins preserve unknown, zero, satang, source methods and venue; sheet flags never grant rights',async()=>{
 const {draft:d}=await loader()(syntheticRef);
 assert.equal(d.tariffs[0].amount,1100.5);assert.equal(d.tariffs[0].netAmount,800.25);assert.equal(d.tariffs[1].amount,null);assert.equal(d.tariffs[1].netAmount,0);
 assert.equal(d.commercial.percent,0);assert.equal(d.commercial.paymentMethodsText,'Cash or card');assert.equal(d.commercial.status,'pending');assert.equal(d.location.status,'unverified');assert.equal(d.location.lat,7);assert.equal(d.rights.oss.status,'pending');assert.equal(d.rights.myuno.status,'pending');assert.equal(d.evidence[0].verifiedAt,undefined);assert.doesNotMatch(JSON.stringify(d),/example.invalid\/(offer|rates|terms|private)/);
});
test('cross-supplier, orphan, duplicate, wrong version and wrong currency fail closed',async()=>{
 for(const edit of [t=>t[3][1][1]='OTHER',t=>t[2][1][1]='UNKNOWN',t=>t[1].push(t[1][1]),t=>t[1][1][23]=2,t=>t[2][1][5]='USD',t=>t[6][1][2]='OTHER']){
  const t=syntheticCrmTables();edit(t);await assert.rejects(loader(t)(syntheticRef));
 }
});
test('changed tabs during read cannot stage a mixed revision',async()=>{
 let count=0;const readTables=async()=>{const t=syntheticCrmTables();if(++count===2)t[2][1][4]=1200;return t};
 await assert.rejects(createCrmSnapshotLoader({readTables,resolveCategory:syntheticPolicy})(syntheticRef),/crm_changed_during_read/);
});
test('mobile and online modes never inherit a venue or guest pin',async()=>{
 for(const mode of ['Выезд','Онлайн']){const t=syntheticCrmTables();t[4][1][2]=mode;const {draft}=await loader(t)(syntheticRef);assert.equal(draft.location.address,undefined);assert.equal(draft.location.mapsUrl,undefined);assert.equal(draft.location.lat,undefined)}
});
test('bounded Google reader uses fixed tabs, authorization, no redirects and exact workbook identity',async()=>{
 const spreadsheetId='synthetic_workbook_1234567890';let calls=0;
 const fetchImpl=async(url,init)=>{calls++;const u=new URL(url);assert.equal(u.origin,'https://sheets.googleapis.com');assert.equal(u.searchParams.getAll('ranges').length,7);assert.equal(init.headers.Authorization,'Bearer synthetic-token');assert.equal(init.redirect,'error');return new Response(JSON.stringify({spreadsheetId,valueRanges:CRM_TABLES.map(([name,last],i)=>({range:"'"+name+"'!A1:"+last+"1000",values:syntheticCrmTables()[i]}))}))};
 const readTables=createSheetsCrmReader({spreadsheetId,getAccessToken:async()=>'synthetic-token',fetchImpl});
 const {draft}=await createCrmSnapshotLoader({readTables,resolveCategory:syntheticPolicy})(syntheticRef);assert.equal(draft.id,'S02');assert.equal(calls,2);
 const bad=createSheetsCrmReader({spreadsheetId,getAccessToken:async()=>'synthetic-token',fetchImpl:async()=>new Response(JSON.stringify({spreadsheetId:'other',valueRanges:[]}))});await assert.rejects(bad(),/crm_schema/);
});
test('observed source to private native contract: receipt readback, unknown price kept, review blocked',async()=>{
 let current=null,audits=0;const errors=[];
 const store={transact:async(scope,fn)=>fn({authorized:scope.actorId==='robot'||scope.actorId==='owner',current,save:async r=>{current=structuredClone(r)},audit:async()=>{audits++},readDecision:async()=>null})};
 const auth=async authorization=>({id:authorization});
 const receive=createCatalogueIngress({channel:'oss',authenticate:auth,store,loadSnapshot:loader(),reportError:async e=>errors.push(e)});
 const send=()=>receive({authorization:'robot',body:syntheticRef});
 assert.equal((await send()).body.code,'staged');assert.equal(current.draft.tariffs[1].amount,null);assert.equal(current.draft.tariffs[0].netAmount,800.25);assert.ok(current.missing.includes('evidence.verified'));assert.ok(current.missing.includes('location.status'));assert.ok(current.missing.includes('commercial.status'));assert.equal((await send()).body.code,'noop');assert.equal(audits,1);
 const review=createCatalogueReview({channel:'oss',authenticate:auth,store,verifyReady:async()=>true,secret:Buffer.alloc(32,9)});
 assert.equal((await review.issue({authorization:'owner',body:syntheticRef})).status,409);
 const plan=planCrmReceipt(syntheticCrmTables(),{...syntheticRef,channel:'oss',key:current.key,digest:current.digest,verified:true});assert.equal(plan.action,'record_private_receipt');
 const t=syntheticCrmTables();t[1][1][23]=2;assert.equal(planCrmReceipt(t,{...syntheticRef,channel:'oss',key:current.key,digest:current.digest,verified:true}).action,'stale');
 assert.equal(planCrmReceipt(syntheticCrmTables(),{...syntheticRef,channel:'oss',key:current.key,digest:current.digest,verified:false}).action,'blocked');assert.deepEqual(errors,[]);
});
test('source observation does not accept invalid date, forged maps hostname or an absent source link as verification',async()=>{
 const t=syntheticCrmTables();t[4][1][8]='https://maps.google.com.evil.invalid/maps';const {draft}=await loader(t)(syntheticRef);assert.equal(draft.location.mapsUrl,undefined);
 t[1][1][22]='2026-02-30';await assert.rejects(loader(t)(syntheticRef),/crm_source/);
});
test('same version with changed stored content or missing flags fails readback',async()=>{
 let current=null;const store={transact:async(scope,fn)=>fn({authorized:true,current,save:async r=>{current=structuredClone(r)},audit:async()=>{}})};
 const receive=createCatalogueIngress({channel:'myuno',authenticate:async()=>({id:'robot'}),store,loadSnapshot:loader(),reportError:async()=>{}});
 const send=()=>receive({authorization:'robot',body:syntheticRef});
 assert.equal((await send()).body.code,'staged');current.missing=[];assert.equal((await send()).body.code,'readback_mismatch');
});

test('registered office is not a verified or candidate service venue',async()=>{
 const t=syntheticCrmTables();t[4][1][2]='Офис';
 const {draft}=await loader(t)(syntheticRef);
 assert.deepEqual(draft.location,{status:'unverified'});
 assert.equal(draft.attributes.locationKind,'Офис');
});

 test('supplier-wide withdrawal overrides offer approval, independently by channel, even with a fresh signed candidate',async()=>{
 for(const [channel,col,offerCol,other] of [['oss',14,18,'myuno'],['myuno',15,19,'oss']]){
  const tables=syntheticCrmTables(),loadObserved=loader(tables);
  const before=await syntheticVerification({channel,ref:syntheticRef,loadObserved});
  assert.equal((await before.load(syntheticRef)).draft.sourceState,'verified');
  tables[0][1][col]='Отозвано';
  assert.equal(tables[1][1][offerCol],'Approved');
  const observed=await loadObserved(syntheticRef);
  assert.equal(observed.draft.rights[channel].status,'revoked');
  assert.equal(observed.draft.rights[other].status,'pending');
  assert.equal((await before.load(syntheticRef)).draft.sourceState,'observed');
  const after=await syntheticVerification({channel,ref:syntheticRef,loadObserved});
  assert.equal((await after.load(syntheticRef)).draft.rights[channel].status,'revoked');
  assert.equal((await after.load(syntheticRef)).draft.sourceState,'observed');
  // No supplier-level grant can override an offer-level withdrawal either.
  tables[0][1][col]='Approved';tables[1][1][offerCol]='revoked';
  assert.equal((await loadObserved(syntheticRef)).draft.rights[channel].status,'revoked');
 }
});
