import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCatalogueIngress,makeServiceAuthenticator,draftKey} from './catalogue-ingress.mjs';
const token='x'.repeat(48),authorization='Bearer '+token,auth=makeServiceAuthenticator({tokenHash:createHash('sha256').update(token).digest('hex'),principalId:'robot'});
const ref={supplierId:'TEST',offerId:'TEST-S01',version:1};
const example=()=>({id:ref.offerId,supplierId:ref.supplierId,version:1,supplierName:'Synthetic',category:'test',title:{en:'Example',ru:'Пример'},description:{en:'Example',ru:'Пример'},supplierContact:'test@example.invalid',evidence:[{field:'title',sourceId:'fixture-1',verifiedAt:'2026-01-01'}],location:{mode:'mobile',serviceArea:'Test area',status:'verified'},tariffs:[{id:'T01',amount:1100.5,currency:'THB',unit:'hour',status:'confirmed',taxes:'included',validity:'2027-01-01'}],commercial:{model:'none',status:'confirmed',percent:0,paymentRecipient:'supplier',paymentMethods:['cash'],deposit:'none',paymentTiming:'after',cancellation:'24h',refund:'supplier',validity:'2027-01-01'},safety:{status:'verified'},fulfilment:'request',attributes:{duration:'60 minutes'},rights:{oss:{status:'approved',sourceId:'fixture-1'}},review:{oss:{status:'approved',version:1}}});
function setup(channel='oss'){
 let current=null,allowed=true,calls=0,reads=0,audits=[],errors=[],corrupt=null,revokeAfterLoad=false,snapshot=example(),published={price:5000};
 const store={transact:async(scope,fn)=>{calls++;let pending=current,entries=[];const out=await fn({authorized:allowed&&scope.actorId==='robot'&&scope.supplierId==='TEST',current:corrupt&&current?corrupt(structuredClone(current)):current,save:async r=>{pending=structuredClone(r)},audit:async e=>entries.push(e)});current=pending;audits.push(...entries);return out}};
 const receive=createCatalogueIngress({channel,authenticate:auth,store,loadSnapshot:async()=>{reads++;if(revokeAfterLoad)allowed=false;return {draft:snapshot,policy:{category:'test',requiredFields:['duration']}}},reportError:async e=>errors.push(e)});
 return {send:(body=ref,header=authorization)=>receive({authorization:header,body}),get current(){return current},get reads(){return reads},get calls(){return calls},audits,errors,published,set draft(v){snapshot=v},revoke:()=>{allowed=false},revokeAfterLoad:()=>{revokeAfterLoad=true},corrupt:(fn=r=>({...r,digest:'0'.repeat(64)}))=>{corrupt=fn}};
}
test('invalid credentials, extra client approval and cross-supplier denied before source read',async()=>{const s=setup();assert.equal((await s.send(ref,'Bearer wrong')).status,401);assert.equal((await s.send({...ref,approvalStatus:'approved'})).status,400);assert.equal((await s.send({...ref,supplierId:'OTHER'})).status,403);assert.equal(s.reads,0)});
test('role revoked between source and transaction',async()=>{const s=setup();s.revokeAfterLoad();assert.equal((await s.send()).status,403);assert.equal(s.current,null)});
test('THB preserved, private inactive readback, no public change',async()=>{const s=setup(),r=await s.send();assert.equal(r.body.code,'staged');assert.equal(s.current.draft.tariffs[0].amount,1100.5);assert.equal(s.current.draft.tariffs[0].currency,'THB');assert.equal(s.current.active,false);assert.equal(s.current.publicationAllowed,false);assert.equal(s.current.draft.review,undefined);assert.equal(s.published.price,5000);assert.equal(s.audits.length,1);assert.equal(s.calls,3)});
test('retry no duplicate, conflict, stale and revision',async()=>{const s=setup();await s.send();assert.equal((await s.send()).body.code,'noop');assert.equal(s.audits.length,1);s.draft={...example(),supplierName:'Changed'};assert.equal((await s.send()).body.code,'conflict');s.draft={...example(),version:2};assert.equal((await s.send({...ref,version:2})).body.code,'staged');s.draft=example();assert.equal((await s.send()).body.code,'stale');assert.equal(s.current.version,2)});
test('revoked rights staged without public mutation',async()=>{const s=setup();await s.send();s.draft={...example(),version:2,rights:{oss:{status:'revoked',sourceId:'fixture-2'}}};assert.equal((await s.send({...ref,version:2})).body.code,'staged');assert.equal(s.current.draft.rights.oss.status,'revoked');assert.equal(s.published.price,5000)});
test('wrong supplier, USD, guest address, duplicate tariff rejected',async()=>{for(const change of [d=>{d.supplierId='OTHER'},d=>{d.tariffs[0].currency='USD'},d=>{d.location.address='private address'},d=>{d.tariffs.push(d.tariffs[0])}]){const s=setup(),d=example();change(d);s.draft=d;assert.equal((await s.send()).status,422);assert.equal(s.current,null)}});
test('missing payment and unverified fixed location stay private',async()=>{const s=setup(),d=example();d.commercial.paymentMethods=[];d.location={mode:'fixed',address:'conflict',status:'unverified',mapsUrl:'https://maps.google.com/?q=1,2'};s.draft=d;assert.equal((await s.send()).status,200);assert.ok(s.current.missing.includes('commercial.paymentMethods'));assert.ok(s.current.missing.includes('location.status'))});
test('extra source fields excluded and receipt contains no private contact',async()=>{const s=setup();s.draft={...example(),rawEmail:'private',guest:{name:'private'},bankAccount:'private'};const r=await s.send();assert.equal(s.current.draft.rawEmail,undefined);assert.equal(s.current.draft.guest,undefined);assert.equal(s.current.draft.bankAccount,undefined);assert.equal(JSON.stringify(r).includes('test@example.invalid'),false)});
test('deterministic isolated channel identities',()=>{assert.notEqual(draftKey('oss','TEST','TEST-S01'),draftKey('myuno','TEST','TEST-S01'));assert.equal(draftKey('oss','TEST','TEST-S01'),draftKey('oss','TEST','TEST-S01'))});
test('corrupt stored digest fails replay',async()=>{const s=setup();await s.send();s.corrupt();assert.equal((await s.send()).status,409);assert.equal(s.errors.length,1)});

test('a newer revision cannot hide corruption of a private source record',async()=>{
 for(const corrupt of [r=>({...r,verified:true}),r=>({...r,draft:{...r.draft,title:{en:'Tampered'}}}),r=>({...r,digest:'0'.repeat(64)}),r=>({...r,draft:{...r.draft,version:99}})]){
  const s=setup();assert.equal((await s.send()).body.code,'staged');
  s.corrupt(corrupt);s.draft={...example(),version:2};
  const result=await s.send({...ref,version:2});
  assert.equal(result.status,409);assert.equal(result.body.code,'readback_mismatch');
  assert.equal(s.current.version,1);assert.equal(s.audits.length,1);assert.equal(s.errors.at(-1).code,'readback_mismatch');
 }
});
