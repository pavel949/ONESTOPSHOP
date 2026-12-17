import test from 'node:test';
import assert from 'node:assert/strict';
import {projectCatalogueHub} from '../server/catalogueHubProjection.mjs';
import {offerHeaders,tariffHeaders,termHeaders} from '../server/catalogueHubQueue.mjs';
function fixture(){const r=Array(24).fill('');Object.assign(r,{0:'SUP-01-S01',1:'SUP-01',2:'Tours',3:'Boat',4:'Катер',14:'SUP-01-C01',16:'https://mail.google.com/private',20:'Pending',21:'Ask host@example.test',23:'1'});return {valueRanges:[{values:[offerHeaders,r]},{values:[tariffHeaders,['SUP-01-S01-T1',r[0],'Tour','','','THB','per boat','1200']]},{values:[termHeaders,['SUP-01-C01','SUP-01','offer',0,'None','']]}]};}
test('exact source adapter preserves draft and null price',()=>{const [d]=projectCatalogueHub(fixture());assert.equal(d.id,'SUP-01-S01');assert.equal(d.status,'pending_review');assert.equal(d.reviewStatus,'Pending');assert.equal(d.tariffs[0].price,null);assert.equal(d.tariffs[0].net,1200);assert.equal(d.commission.rate,0);assert.doesNotMatch(JSON.stringify(d),/mail.google|example.test/)});
test('source range count fails closed',()=>{const a=fixture();a.valueRanges.pop();assert.throws(()=>projectCatalogueHub(a),/source_schema/)});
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

test('revoked administrator after upstream read cannot receive data',async()=>{let checks=0,body;const res={set(){},sendStatus(n){body=n},json(x){body=x},status(){return res}};await makeCatalogueHubHandler({requireUser:async()=>({uid:'owner'}),isAdmin:async()=>++checks===1,ownerUids:()=>['owner'],readOffers:async()=>projectCatalogueHub(fixture())})({},res);assert.equal(body,403)});

import {authorizeCatalogueViewer} from '../server/catalogueHubAccess.mjs';
test('private overview rejects session loss, identity substitution, role or owner scope withdrawal during source read',async()=>{
 for(const scenario of ['session','identity','role','scope']){
  let viewer={uid:'owner'},admins=true,owners=['owner','other'];
  const deps={readIdentity:async()=>viewer,ownerUids:()=>owners,isAdmin:async()=>admins};
  const first=await authorizeCatalogueViewer(deps);assert.equal(first.status,200);
  if(scenario==='session')viewer=null;
  if(scenario==='identity')viewer={uid:'other'};
  if(scenario==='role')admins=false;
  if(scenario==='scope')owners=['other'];
  const second=await authorizeCatalogueViewer(deps,first.viewer.uid);
  assert.equal(second.status,scenario==='session'?401:403);assert.equal(second.viewer,null);
 }
});
test('private overview rejects scope withdrawal during role lookup',async()=>{
 let owners=['owner'];
 const result=await authorizeCatalogueViewer({readIdentity:async()=>({uid:'owner'}),ownerUids:()=>owners,isAdmin:async()=>{owners=[];return true}});
 assert.equal(result.status,403);assert.equal(result.viewer,null);
});

test('private HTTP response contains no data when the session disappears after the source read',async()=>{let viewer={uid:'owner'},body;const res={set(){},sendStatus(n){body=n},json(x){body=x},status(){return res}};await makeCatalogueHubHandler({requireUser:async()=>viewer,isAdmin:async()=>true,ownerUids:()=>['owner'],readOffers:async()=>{viewer=null;return projectCatalogueHub(fixture())}})({},res);assert.equal(body,401)});
