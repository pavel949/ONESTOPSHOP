import test from 'node:test';
import assert from 'node:assert/strict';
import {createCatalogueOwnerHttp} from './catalogue-owner-http.mjs';
import {createOwnerReviewClient} from '../src/components/catalogueOwnerClient.mjs';
import {createCatalogueReview} from './catalogue-review.mjs';
import {draftKey,prepareCatalogueSnapshot} from './catalogue-ingress.mjs';
const ref={supplierId:'TEST',offerId:'S01',version:1},channel='oss';
function setup(){
 const rawDraft={id:ref.offerId,supplierId:ref.supplierId,version:1,category:'test',supplierName:'Synthetic',supplierContact:'private@example.invalid',title:{en:'Service'},evidence:[{field:'title',sourceId:'proof',verifiedAt:'2026-12-15'}],rights:{oss:{status:'approved',sourceId:'proof'}},tariffs:[{id:'T01',amount:1100.5,currency:'THB',unit:'hour',status:'confirmed',validity:'2027-01-01'}],commercial:{status:'confirmed',percent:0,paymentMethods:['cash'],validity:'2027-01-01'}};
 const {draft}=prepareCatalogueSnapshot({draft:rawDraft,policy:{category:'test',requiredFields:[]}},ref);
 let current={key:draftKey(channel,ref.supplierId,ref.offerId),channel,id:ref.offerId,supplierId:ref.supplierId,version:1,digest:draft.digest,visibility:'private',active:false,verified:false,publicationAllowed:false,missing:[],draft};
 let decision=null,allowed=true,verified=true;
 const store={transact:async(scope,fn)=>fn({authorized:allowed&&scope.actorId==='owner'&&scope.supplierId==='TEST'&&scope.role==='review',current,readDecision:async()=>decision,saveDecision:async x=>{decision=x}})};
 const review=createCatalogueReview({channel,authenticate:async a=>a==='Bearer owner'?{id:'owner'}:null,store,verifyReady:async()=>verified,secret:Buffer.alloc(32,3),clock:()=>Date.parse('2026-12-15T00:00:00Z')});
 const http=createCatalogueOwnerHttp({channel,review});
 const raw=(body,auth='Bearer owner')=>http(new Request('http://127.0.0.1/review',{method:'POST',headers:{Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)}));
 const request=async body=>{const r=await raw(body);if(!r.ok)throw Error('review_unavailable');return r.json()};
 return {raw,client:createOwnerReviewClient({channel,ref,request}),get current(){return current},get decision(){return decision},revoke:()=>allowed=false,withdraw:()=>verified=false};
}
test('owner sees native THB and terms, contact field omitted; decision read back',async()=>{
 const s=setup(),shown=await s.client.inspect();assert.equal(shown.code,'ready');assert.ok(shown.details.some(d=>d.value==='1100.5'));assert.ok(shown.details.some(d=>d.value==='cash'));assert.doesNotMatch(JSON.stringify(shown),/private@example.invalid/);
 const r=await s.client.decide(shown,'approve');assert.equal(r.code,'approved');assert.equal(r.publicationAllowed,false);assert.equal(s.current.active,false);assert.equal(s.decision.decision,'approve');
 s.withdraw();assert.equal((await s.client.inspect()).code,'approval_invalidated');
});
test('unauthorized, cross-scope, injected channel, stale digest, oversized and revoked denied',async()=>{
 const s=setup();
 assert.equal((await s.raw({action:'status',...ref},'Bearer guest')).status,401);
 assert.equal((await s.raw({action:'status',...ref,supplierId:'OTHER'})).status,403);
 assert.equal((await s.raw({action:'status',...ref,channel:'myuno'})).status,400);
 assert.equal((await s.raw({action:'issue',...ref,expectedDigest:'b'.repeat(64)})).status,409);
 assert.equal((await s.raw({action:'status',...ref,extra:'x'.repeat(9000)})).status,400);
 const shown=await s.client.inspect();s.revoke();await assert.rejects(s.client.decide(shown,'approve'));assert.equal(s.decision,null);
});
test('client refuses wrong revision or success without native readback',async()=>{
 const s=setup(),shown=await s.client.inspect();s.current.digest='b'.repeat(64);await assert.rejects(s.client.decide(shown,'approve'));assert.equal(s.decision,null);
 const c=createOwnerReviewClient({channel,ref,request:async body=>body.action==='issue'?{code:'ready',channel,version:1,digest:shown.digest,publicationAllowed:false,token:'fake'}:{...shown,code:'approved'}});
 await assert.rejects(c.decide(shown,'approve'),/decision_readback_mismatch/);
});
