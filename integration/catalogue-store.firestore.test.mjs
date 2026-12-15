import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {doc,getDocFromServer,setDoc,collection,getDocsFromServer} from 'firebase/firestore';
import {createCatalogueIngress,draftKey} from './catalogue-ingress.mjs';
import {createCatalogueReview} from './catalogue-review.mjs';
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
  await db.doc('catalogueHubPrincipals/robot').update({active:false});
  assert.equal((await send({...ref,version:2})).status,403);
 }finally{await env.cleanup();await deleteApp(app)}
});
