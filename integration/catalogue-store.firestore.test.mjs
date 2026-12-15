import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDocFromServer,setDoc,collection,getDocsFromServer} from 'firebase/firestore';
import {createCatalogueIngress,draftKey} from './catalogue-ingress.mjs';
import {createCatalogueReview} from './catalogue-review.mjs';
import {createSourceReviewVerifier} from './catalogue-verification.mjs';
import {createCatalogueReconciliation} from './catalogue-reconcile.mjs';
import {syntheticVerification} from './catalogue-verification-fixture.mjs';
import {createCatalogueOwnerHttp} from './catalogue-owner-http.mjs';
import {createOwnerReviewClient} from '../src/components/catalogueOwnerClient.mjs';
import {exerciseOwnerBrowser} from './catalogue-owner-browser.mjs';
import {createCrmSnapshotLoader} from './catalogue-crm-loader.mjs';
import {syntheticCrmTables,syntheticRef,syntheticPolicy} from './catalogue-crm-fixture.mjs';
import {createFirestoreEmulatorCatalogueStore} from './catalogue-store.firestore.mjs';
const projectId='demo-catalogue-hub',ref={supplierId:'TEST',offerId:'S01',version:1},channel='oss',key=draftKey(channel,ref.supplierId,ref.offerId);
const fixture=()=>({id:ref.offerId,supplierId:ref.supplierId,version:1,supplierName:'Synthetic',category:'test',title:{en:'Example',ru:'Пример'},description:{en:'Example',ru:'Пример'},supplierContact:'test@example.invalid',evidence:[{field:'title',sourceId:'fixture-1',verifiedAt:'2026-12-15'}],location:{mode:'mobile',serviceArea:'Test area',status:'verified'},tariffs:[{id:'T01',amount:1100.5,currency:'THB',unit:'hour',status:'confirmed',taxes:'included',validity:'2027-01-01'}],commercial:{model:'none',status:'confirmed',percent:0,paymentRecipient:'supplier',paymentMethods:['cash'],deposit:'none',paymentTiming:'after',cancellation:'24h',refund:'supplier',validity:'2027-01-01'},safety:{status:'verified'},fulfilment:'request',attributes:{duration:'60 minutes'},rights:{oss:{status:'approved',sourceId:'fixture-1'}}});
test('native Firestore private queue, immutable revisions, ACL, review and anonymous denial',async()=>{
 const host=process.env.FIRESTORE_EMULATOR_HOST??'';assert.match(host,/^(127\.0\.0\.1|localhost):\d+$/);
 const app=initializeApp({projectId},'catalogue-hub-emulator');
 const db=getFirestore(app);
 const env=await initializeTestEnvironment({projectId,firestore:{host:host.split(':')[0],port:Number(host.split(':')[1]),rules:readFileSync('firestore.rules','utf8')}});
 try{
  await env.clearFirestore();
  await db.doc('catalogueHubPrincipals/robot').set({active:true,roles:['intake'],channels:['oss'],suppliers:['TEST']});
  await db.doc('catalogueHubPrincipals/owner').set({active:true,roles:['review'],channels:['oss'],suppliers:['TEST']});
  await db.doc('admins/owner').set({active:true});
  const store=createFirestoreEmulatorCatalogueStore(db,{projectId,channel});
  let snapshot=fixture();
  const authenticate=async authorization=>['robot','owner'].includes(authorization)?{id:authorization}:null;
  const ingest=createCatalogueIngress({channel,authenticate,store,reportError:store.reportError,loadSnapshot:async()=>({draft:snapshot,policy:{category:'test',requiredFields:['duration']}})});
  const send=(body=ref,authorization='robot')=>ingest({authorization,body});
  assert.equal((await send(ref,'owner')).status,403);
  assert.equal((await send({...ref,supplierId:'OTHER'})).status,403);
  const first=await send();assert.equal(first.body.code,'staged');
  assert.equal((await send()).body.code,'noop');
  const saved=(await db.doc('catalogueHubDrafts/'+key).get()).data();assert.equal(saved.draft.tariffs[0].amount,1100.5);assert.equal(saved.active,false);
  assert.equal((await db.collection('catalogueHubDrafts/'+key+'/revisions').get()).size,1);
  for(const client of [env.unauthenticatedContext().firestore(),env.authenticatedContext('stranger').firestore(),env.authenticatedContext('owner').firestore()]){
   await assertFails(getDocFromServer(doc(client,'catalogueHubDrafts',key)));
   await assertFails(getDocsFromServer(collection(client,'catalogueHubDrafts')));
   await assertFails(setDoc(doc(client,'catalogueHubDrafts',key),{active:true}));
  }
  const review=createCatalogueReview({channel,authenticate,store,verifyReady:async()=>true,secret:Buffer.alloc(32,9),clock:()=>Date.parse('2026-12-15T00:00:00Z')});
  assert.equal((await review.issue({authorization:'robot',body:ref})).status,403);
  const ready=await review.issue({authorization:'owner',body:ref});assert.equal(ready.status,200);
  const decision={...ref,token:ready.body.token,decision:'approve'};
  assert.equal((await review.decide({authorization:'owner',body:decision})).body.code,'decided');
  assert.equal((await review.decide({authorization:'owner',body:decision})).body.code,'noop');
  snapshot={...fixture(),version:2,rights:{oss:{status:'revoked',sourceId:'fixture-2'}}};
  assert.equal((await send({...ref,version:2})).body.code,'staged');
  assert.equal((await review.decide({authorization:'owner',body:decision})).status,409);
  assert.equal((await review.issue({authorization:'owner',body:{...ref,version:2}})).status,409);
  assert.equal((await db.collection('catalogueHubDrafts/'+key+'/revisions').get()).size,2);
  assert.equal((await db.doc('catalogueHubDrafts/'+key+'/decisions/1').get()).get('decision'),'approve');
  assert.equal((await db.doc('catalogueHubDrafts/'+key).get()).get('active'),false);
  assert.equal((await db.collection('serviceProviders').get()).size,0);
  assert.equal((await db.collection('catalogOfferings').get()).size,0);
  const crmIngress=createCatalogueIngress({channel,authenticate,store,reportError:store.reportError,loadSnapshot:createCrmSnapshotLoader({readTables:async()=>syntheticCrmTables(),resolveCategory:syntheticPolicy})});
  const crmSend=()=>crmIngress({authorization:'robot',body:syntheticRef});
  const crmReceipt=await crmSend();assert.equal(crmReceipt.body.code,'staged');assert.equal((await crmSend()).body.code,'noop');
  const crmKey=draftKey(channel,syntheticRef.supplierId,syntheticRef.offerId);
  const fromCrm=(await db.doc('catalogueHubDrafts/'+crmKey).get()).data();
  assert.equal(fromCrm.draft.tariffs[1].amount,null);assert.equal(fromCrm.draft.tariffs[0].netAmount,800.25);assert.equal(fromCrm.active,false);assert.ok(fromCrm.missing.includes('evidence.verified'));
  assert.equal((await review.issue({authorization:'owner',body:syntheticRef})).status,409);
  // Real native path: observed v1 cannot be silently replaced by verification.
  // The source owner advances the CRM revision before independently signing v2.
  let versionTables=syntheticCrmTables();
  const readVersionTables=async()=>structuredClone(versionTables);
  const observedLoader=createCrmSnapshotLoader({readTables:readVersionTables,resolveCategory:syntheticPolicy});
  let proof=await syntheticVerification({channel,ref:syntheticRef,loadObserved:observedLoader});
  let verifiedLoader=proof.load;
  const verifiedIngress=createCatalogueIngress({channel,authenticate,store,reportError:store.reportError,loadSnapshot:r=>verifiedLoader(r)});
  assert.equal((await verifiedIngress({authorization:'robot',body:syntheticRef})).body.code,'conflict');
  versionTables[1][1][23]=2;versionTables[6][1][1]=2;
  const v2={...syntheticRef,version:2};
  proof=await syntheticVerification({channel,ref:v2,loadObserved:observedLoader});verifiedLoader=proof.load;
  const second=await verifiedIngress({authorization:'robot',body:v2});
  assert.equal(second.body.code,'staged');assert.equal(second.body.missingCount,0);
  const reconcile=createCatalogueReconciliation({channel,authenticate,store,reportError:store.reportError,loadSnapshot:r=>verifiedLoader(r),readTables:readVersionTables});
  const receipt=await reconcile({authorization:'robot',body:{...v2,digest:second.body.digest}});
  assert.equal(receipt.body.code,'verified');assert.equal(receipt.body.plan.version,2);
  const ownerReview=createCatalogueReview({channel,authenticate,store,verifyReady:createSourceReviewVerifier(r=>verifiedLoader(r)),secret:Buffer.alloc(32,9),clock:()=>proof.now});
  assert.equal((await ownerReview.status({authorization:'owner',body:v2})).body.code,'ready');
  const http=createCatalogueOwnerHttp({channel,review:ownerReview});
  const request=async body=>{const response=await http(new Request('http://127.0.0.1/review',{method:'POST',headers:{Authorization:'owner','Content-Type':'application/json'},body:JSON.stringify(body)}));if(!response.ok)throw Error('review_unavailable');return response.json()};
  const client=createOwnerReviewClient({channel,ref:v2,request});
  const shown=await client.inspect();assert.equal(shown.code,'ready');assert.equal(shown.digest,second.body.digest);
  assert.ok(shown.details.some(x=>x.value==='1100.5'));assert.doesNotMatch(JSON.stringify(shown),/supplier@example.invalid/);
  if(process.env.CATALOGUE_HUB_BROWSER==='1'){
   await exerciseOwnerBrowser({http,channel,ref:v2,withdraw:async()=>{versionTables[1][1][18]='revoked'}});
  }else{
   const result=await client.decide(shown,'approve');assert.equal(result.code,'approved');assert.equal(result.publicationAllowed,false);
   assert.equal((await client.inspect()).code,'approved');
  }
  // Source withdrawal invalidates eligibility without deleting the historic decision.
  versionTables[1][1][18]='revoked';
  assert.equal((await ownerReview.status({authorization:'owner',body:v2})).body.code,'approval_invalidated');
  await assert.rejects(client.decide(shown,'approve'));
  assert.equal((await client.inspect()).code,'approval_invalidated');
  const priorCrm=(await db.doc('catalogueHubDrafts/'+crmKey+'/revisions/1').get()).data();
  assert.equal(priorCrm.draft.sourceState,'observed');assert.equal((await db.doc('catalogueHubDrafts/'+crmKey+'/decisions/2').get()).get('decision'),'approve');
  assert.equal((await db.doc('catalogueHubDrafts/'+crmKey).get()).get('active'),false);
  await db.doc('catalogueHubPrincipals/robot').update({active:false});
  assert.equal((await send({...ref,version:2})).status,403);
 }finally{await env.cleanup();await deleteApp(app)}
});
