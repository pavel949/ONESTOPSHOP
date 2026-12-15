import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogueReview} from './catalogue-review.mjs';
import {draftKey} from './catalogue-ingress.mjs';
const ref={supplierId:'TEST',offerId:'S01',version:1},key=draftKey('oss',ref.supplierId,ref.offerId);
function setup(){
 let now=Date.parse('2026-12-15T00:00:00Z'),allowed=true,verified=true,decisions=new Map(),dropWrite=false;
 const record={key,channel:'oss',id:ref.offerId,supplierId:ref.supplierId,version:1,digest:'a'.repeat(64),visibility:'private',active:false,verified:false,publicationAllowed:false,missing:[],draft:{rights:{oss:{status:'approved',sourceId:'proof'},myuno:{status:'pending'}},tariffs:[{currency:'THB',status:'confirmed',validity:'2027-01-01'}],commercial:{status:'confirmed',validity:'2027-01-01'}}};
 const store={transact:async(scope,fn)=>fn({authorized:allowed&&scope.actorId==='owner'&&scope.supplierId==='TEST'&&scope.role==='review',current:record,readDecision:async v=>decisions.get(v),saveDecision:async d=>{if(decisions.has(d.version))throw Error('duplicate');if(!dropWrite)decisions.set(d.version,d)}})};
 const make=ch=>createCatalogueReview({channel:ch,authenticate:async a=>a==='owner'||a==='robot'?{id:a}:null,store,verifyReady:async()=>verified,secret:Buffer.alloc(32,5),clock:()=>now});
 const api=make('oss');
 return {record,decisions,api,drop:()=>{dropWrite=true},other:make('myuno'),issue:(a='owner',body=ref)=>api.issue({authorization:a,body}),decide:(token,decision='approve',a='owner',body=ref)=>api.decide({authorization:a,body:{...body,decision,token}}),revoke:()=>allowed=false,unverify:()=>verified=false,advance:ms=>now+=ms};
}
test('owner decides exact private version, retry idempotent, conflict denied',async()=>{
 const s=setup(),r=await s.issue();assert.equal(r.status,200);assert.equal((await s.decide(r.body.token)).body.code,'decided');assert.equal((await s.decide(r.body.token)).body.code,'noop');assert.equal((await s.decide(r.body.token,'reject')).body.code,'decision_conflict');assert.equal(s.decisions.size,1);assert.equal(s.record.active,false);assert.equal(s.decisions.get(1).publicationAllowed,false);
});
test('intake robot and unauthorized supplier cannot issue',async()=>{
 const s=setup();assert.equal((await s.issue('robot')).status,403);assert.equal((await s.issue('owner',{...ref,supplierId:'OTHER'})).status,403);
});
test('review token bound to channel, actor and digest',async()=>{
 const s=setup(),r=await s.issue();assert.equal((await s.other.decide({authorization:'owner',body:{...ref,decision:'approve',token:r.body.token}})).status,409);assert.equal((await s.decide(r.body.token,'approve','robot')).status,409);s.record.digest='b'.repeat(64);assert.equal((await s.decide(r.body.token)).status,409);assert.equal(s.decisions.size,0);
});
test('revocation or expired token denies decision',async()=>{
 const s=setup(),r=await s.issue();s.revoke();assert.equal((await s.decide(r.body.token)).status,403);const t=setup(),q=await t.issue();t.advance(300001);assert.equal((await t.decide(q.body.token)).status,409);
});
test('missing fields, source verification and rights block review',async()=>{
 for(const change of [s=>s.record.missing=['location.address'],s=>s.unverify(),s=>s.record.draft.rights.oss.status='revoked',s=>s.record.draft.commercial.validity='2025-12-15']){
  const s=setup();change(s);assert.equal((await s.issue()).status,409);
 }
 const s=setup(),r=await s.issue();s.record.draft.rights.oss.status='revoked';assert.equal((await s.decide(r.body.token)).status,409);
});
test('new revision preserves historic decision and needs new approval',async()=>{
 const s=setup(),r=await s.issue();await s.decide(r.body.token);s.record.version=2;s.record.digest='b'.repeat(64);assert.equal((await s.decide(r.body.token)).status,409);assert.equal(s.decisions.get(1).digest,'a'.repeat(64));assert.equal((await s.issue('owner',{...ref,version:2})).status,200);assert.equal(s.decisions.has(2),false);
});

test('owner decision is not successful without independent readback; readiness status is scoped',async()=>{const s=setup(),r=await s.issue();assert.equal((await s.api.status({authorization:'robot',body:ref})).status,403);assert.equal((await s.api.status({authorization:'owner',body:ref})).body.code,'ready');s.drop();assert.equal((await s.decide(r.body.token)).body.code,'decision_readback_mismatch');assert.equal(s.decisions.size,0);});
test('Bangkok validity cutoff and invalid dates block review',async()=>{const s=setup();s.record.draft.commercial.validity='2026-02-30';assert.equal((await s.issue()).status,409);const t=setup();t.record.draft.commercial.validity='2026-12-15';t.advance(17*3600000);assert.equal((await t.issue()).status,409)});
