import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {createCatalogueIngress,prepareCatalogueSnapshot,draftKey} from './catalogue-ingress.mjs';
import {createCrmSnapshotLoader,planCrmReceipt} from './catalogue-crm-loader.mjs';
import {createCatalogueReconciliation} from './catalogue-reconcile.mjs';
import {createVerifiedSnapshotLoader,createSourceReviewVerifier,policyDigest} from './catalogue-verification.mjs';
import {syntheticCrmTables,syntheticRef,syntheticPolicy} from './catalogue-crm-fixture.mjs';
const ref=syntheticRef,channel='oss';
function env(ch=channel){
 let tables=syntheticCrmTables(),current=null,allowed=true,reads=0;
 const loadSnapshot=createCrmSnapshotLoader({readTables:async()=>{reads++;return structuredClone(tables)},resolveCategory:syntheticPolicy});
 const store={transact:async(s,fn)=>fn({authorized:allowed&&s.actorId==='robot'&&s.supplierId==='TEST',current,save:async r=>{current=structuredClone(r)},audit:async()=>{}})};
 const authenticate=async authorization=>authorization==='robot'?{id:'robot'}:null;
 const errors=[],reportError=async e=>errors.push(e);
 const ingest=createCatalogueIngress({channel:ch,authenticate,store,loadSnapshot,reportError});
 const reconcile=createCatalogueReconciliation({channel:ch,authenticate,store,loadSnapshot,readTables:async()=>structuredClone(tables),reportError});
 return {loadSnapshot,store,errors,ingest:()=>ingest({authorization:'robot',body:ref}),reconcile:(digest,authorization='robot',extra={})=>reconcile({authorization,body:{...ref,digest,...extra}}),get record(){return current},get tables(){return tables},get reads(){return reads},revoke:()=>allowed=false,clear:()=>current=null};
}
test('receipt requires deterministic channel key and positive version',()=>{
 const t=syntheticCrmTables(),base={...ref,channel,digest:'a'.repeat(64),verified:true,key:draftKey(channel,ref.supplierId,ref.offerId)};
 assert.equal(planCrmReceipt(t,base).action,'record_private_receipt');
 for(const p of [{key:'ch_'+'a'.repeat(64)},{key:draftKey('myuno',ref.supplierId,ref.offerId)},{version:0},{verified:false}])assert.equal(planCrmReceipt(t,{...base,...p}).action,'blocked');
});
test('reconciliation requires live role and native record, rejects fake flag or stale digest',async()=>{
 const e=env(),p=prepareCatalogueSnapshot(await e.loadSnapshot(ref),ref),digest=p.draft.digest;
 const before=e.reads;assert.equal((await e.reconcile(digest,'intruder')).status,401);assert.equal(e.reads,before);
 assert.equal((await e.reconcile(digest,'robot',{verified:true})).status,400);
 assert.equal((await e.reconcile(digest)).body.code,'readback_mismatch');
 assert.equal((await e.ingest()).body.code,'staged');
 const r=await e.reconcile(digest);assert.equal(r.status,200);assert.equal(r.body.plan.action,'record_private_receipt');
 assert.equal((await e.reconcile('b'.repeat(64))).body.code,'conflict');
 e.revoke();assert.equal((await e.reconcile(digest)).status,403);
});
test('receipt rechecks entire native record, source revision and channel conflict',async()=>{
 const e=env();const first=await e.ingest(),d=first.body.digest;
 e.record.draft.tariffs[0].amount=1;assert.equal((await e.reconcile(d)).body.code,'readback_mismatch');e.record.draft.tariffs[0].amount=1100.5;
 e.tables[6][1][4]='legacy-id';assert.equal((await e.reconcile(d)).body.code,'conflict');e.tables[6][1][4]='';
 e.tables[2][1][4]=1200;assert.equal((await e.reconcile(d)).body.code,'conflict');
});
test('myUNO cannot issue a synchronization receipt from a private queue alone',async()=>{
 const e=env('myuno'),first=await e.ingest();
 assert.equal(first.body.code,'staged');
 const result=await e.reconcile(first.body.digest);
 assert.equal(result.status,409);assert.equal(result.body.code,'readback_mismatch');
 assert.equal(Object.hasOwn(result.body,'plan'),false);
 assert.equal(e.errors.at(-1).code,'readback_mismatch');
});
const now=Date.parse('2026-12-15T06:00:00Z');
const canonical=v=>v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
async function verifiedEnv(){
 const e=env(),observed=await e.loadSnapshot(ref),o=prepareCatalogueSnapshot(observed,ref);
 const d=structuredClone(o.draft);
 d.sourceState='verified';d.description={en:'Example',ru:'Пример'};d.fulfilment='request';
 d.location.status='verified';d.safety={status:'verified'};
 d.evidence=[{field:'offer',sourceId:'proof',verifiedAt:'2026-12-15'}];
 d.tariffs=d.tariffs.map(t=>({...t,amount:t.amount??0,priceKind:t.amount===null?'free':'paid',status:'confirmed',taxes:'Included',validity:'2027-01-01'}));
 d.commercial={model:'none',percent:0,status:'confirmed',paymentRecipient:'supplier',paymentMethods:['cash','card'],deposit:'none',paymentTiming:'after',cancellation:'24h',refund:'supplier',validity:'2027-01-01'};
 d.rights={oss:{status:'approved',sourceId:'proof'},myuno:{status:'pending'}};
 const prepared=prepareCatalogueSnapshot({draft:d,policy:observed.policy},ref);assert.equal(prepared.missing.length,0);
 const groups=['identity','descriptions','commercial','location','safety','fulfilment','category','media','rights.oss','tariffs.T01','tariffs.T02','attributes.schedule'];
 let bundle={...ref,channel,sourceDigest:o.draft.digest,policyDigest:policyDigest(observed.policy),candidateDigest:prepared.draft.digest,proofs:groups.map(group=>({group,sourceId:'proof',checkedAt:'2026-12-15',expiresOn:'2027-01-01'})),issuedAt:now-1000,expiresAt:now+10000,candidate:d};
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const resign=()=>{const {candidate,signature,...payload}=bundle;bundle.signature=sign(null,Buffer.from(canonical(payload)),privateKey).toString('base64url')};resign();
 const load=createVerifiedSnapshotLoader({channel,loadObserved:e.loadSnapshot,loadVerification:async()=>bundle,publicKey,clock:()=>now});
 return {e,load,bundle,resign,observed:o.draft,privateKey,publicKey};
}
test('independently signed exact source, policy, candidate and evidence can be reviewable',async()=>{
 const v=await verifiedEnv(),s=await v.load(ref);assert.equal(s.draft.sourceState,'verified');
 const p=prepareCatalogueSnapshot(s,ref),record={channel,key:draftKey(channel,ref.supplierId,ref.offerId),id:ref.offerId,supplierId:ref.supplierId,version:ref.version,digest:p.draft.digest,visibility:'private',active:false,verified:false,publicationAllowed:false,draft:p.draft,missing:p.missing};
 assert.equal(await createSourceReviewVerifier(v.load)(record,channel),true);
 v.e.tables[2][1][4]=1200;assert.equal((await v.load(ref)).draft.sourceState,'observed');
 assert.equal(await createSourceReviewVerifier(v.load)(record,channel),false);
});
test('forged, expired, wrong channel, missing proof, modified candidate or revoked source remain observed',async()=>{
 for(const change of [v=>{v.bundle.signature='0'.repeat(64)},v=>{v.bundle.expiresAt=now;v.resign()},v=>{v.bundle.channel='myuno';v.resign()},v=>{v.bundle.proofs.pop();v.resign()},v=>{v.bundle.candidate.tariffs[0].amount=1},v=>{v.e.tables[1][1][18]='revoked'}]){
  const v=await verifiedEnv();change(v);assert.equal((await v.load(ref)).draft.sourceState,'observed');
 }
});
test('signed candidate cannot silently change known price or net rate',async()=>{
 const v=await verifiedEnv();v.bundle.candidate.tariffs[0].netAmount=1;
 const s=await v.e.loadSnapshot(ref);
 v.bundle.candidateDigest=prepareCatalogueSnapshot({draft:v.bundle.candidate,policy:s.policy},ref).draft.digest;v.resign();
 assert.equal((await v.load(ref)).draft.sourceState,'observed');
});

test('intake rejects a private signing key and altered stored draft despite unchanged digest',async()=>{
 const v=await verifiedEnv();assert.throws(()=>createVerifiedSnapshotLoader({channel,loadObserved:v.e.loadSnapshot,loadVerification:async()=>v.bundle,publicKey:v.privateKey,clock:()=>now}),/configuration/);
 const p=prepareCatalogueSnapshot(await v.load(ref),ref),r={channel,key:draftKey(channel,ref.supplierId,ref.offerId),id:ref.offerId,supplierId:ref.supplierId,version:ref.version,digest:p.draft.digest,visibility:'private',active:false,verified:false,publicationAllowed:false,draft:structuredClone(p.draft),missing:[]};
 assert.equal(await createSourceReviewVerifier(v.load)(r,channel),true);r.draft.tariffs[0].amount=1;assert.equal(await createSourceReviewVerifier(v.load)(r,channel),false);
});
test('independent verification cannot grant another channel or change a known commission',async()=>{
 for(const change of [v=>v.bundle.candidate.rights.myuno={status:'approved',sourceId:'proof'},v=>v.bundle.candidate.commercial={...v.bundle.candidate.commercial,model:'commission',percent:10,base:'paid',settlement:'monthly'}]){
 const v=await verifiedEnv();change(v);const o=await v.e.loadSnapshot(ref);v.bundle.candidateDigest=prepareCatalogueSnapshot({draft:v.bundle.candidate,policy:o.policy},ref).draft.digest;v.resign();assert.equal((await v.load(ref)).draft.sourceState,'observed');}
});
