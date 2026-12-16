import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import postgres from 'postgres';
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
import {exerciseNativeMyuno} from './catalogue-native-myuno.acceptance.mjs';
import {createPostgresTestCatalogueStore} from './catalogue-store.pg.mjs';
const channel='myuno',ref={supplierId:'TEST',offerId:'S01',version:1},key=draftKey(channel,ref.supplierId,ref.offerId);
const fixture=()=>({id:ref.offerId,supplierId:ref.supplierId,version:1,supplierName:'Synthetic',category:'test',title:{en:'Example',ru:'Пример'},description:{en:'Example',ru:'Пример'},supplierContact:'test@example.invalid',evidence:[{field:'title',sourceId:'fixture-1',verifiedAt:'2026-12-15'}],location:{mode:'mobile',serviceArea:'Test area',status:'verified'},tariffs:[{id:'T01',amount:1100.5,currency:'THB',unit:'hour',status:'confirmed',taxes:'included',validity:'2027-01-01'}],commercial:{model:'none',status:'confirmed',percent:0,paymentRecipient:'supplier',paymentMethods:['cash'],deposit:'none',paymentTiming:'after',cancellation:'24h',refund:'supplier',validity:'2027-01-01'},safety:{status:'verified'},fulfilment:'request',attributes:{duration:'60 minutes'},rights:{myuno:{status:'approved',sourceId:'fixture-1'}}});
test('native PostgreSQL private queue, ACL, denied client roles, review and history',async()=>{
 assert.equal(process.env.CATALOGUE_HUB_TEST_ONLY,'1');
 const adminUrl=new URL(process.env.CATALOGUE_HUB_TEST_ADMIN_URL),workerUrl=new URL(process.env.CATALOGUE_HUB_TEST_WORKER_URL);
 for(const u of [adminUrl,workerUrl]){assert.ok(['127.0.0.1','localhost'].includes(u.hostname));assert.equal(u.pathname,'/catalogue_hub_test')}
 const admin=postgres(adminUrl.href,{max:1}),worker=postgres(workerUrl.href,{max:1});
 try{
  const [a]=await admin`select current_database() as db, current_user as actor`;assert.equal(a.db,'catalogue_hub_test');assert.equal(a.actor,'postgres');
  await admin.unsafe(readFileSync('integration/catalogue-store.pg.sql','utf8'));
  await admin`insert into catalogue_hub_private.principals values ('robot',true,ARRAY['intake'],ARRAY['myuno'],ARRAY['TEST']),('owner',true,ARRAY['review'],ARRAY['myuno'],ARRAY['TEST'])`;
  for(const role of ['anon','authenticated']){
   await assert.rejects(admin.begin(async tx=>{await tx.unsafe('set local role '+role);await tx`select * from catalogue_hub_private.drafts`}),/permission denied/i);
  }
  const store=createPostgresTestCatalogueStore(worker,{channel});let snapshot=fixture();
  const authenticate=async authorization=>['robot','owner'].includes(authorization)?{id:authorization}:null;
  const ingest=createCatalogueIngress({channel,authenticate,store,reportError:store.reportError,loadSnapshot:async()=>({draft:snapshot,policy:{category:'test',requiredFields:['duration']}})});
  const send=(body=ref,authorization='robot')=>ingest({authorization,body});
  assert.equal((await send(ref,'owner')).status,403);assert.equal((await send({...ref,supplierId:'OTHER'})).status,403);
  assert.equal((await send()).body.code,'staged');assert.equal((await send()).body.code,'noop');
  const [r]=await admin`select record from catalogue_hub_private.drafts where key=${key}`;assert.equal(r.record.draft.tariffs[0].currency,'THB');assert.equal(r.record.draft.tariffs[0].amount,1100.5);assert.equal(r.record.active,false);
  const review=createCatalogueReview({channel,authenticate,store,verifyReady:async()=>true,secret:Buffer.alloc(32,9),clock:()=>Date.parse('2026-12-15T00:00:00Z')});
  const ready=await review.issue({authorization:'owner',body:ref});assert.equal(ready.status,200);
  const decision={...ref,token:ready.body.token,decision:'approve'};
  assert.equal((await review.decide({authorization:'owner',body:decision})).body.code,'decided');assert.equal((await review.decide({authorization:'owner',body:decision})).body.code,'noop');
  snapshot={...fixture(),version:2,rights:{myuno:{status:'revoked',sourceId:'fixture-2'}}};
  assert.equal((await send({...ref,version:2})).body.code,'staged');assert.equal((await review.issue({authorization:'owner',body:{...ref,version:2}})).status,409);
  assert.equal((await review.decide({authorization:'owner',body:decision})).status,409);
  const rows=await admin`select version,record from catalogue_hub_private.revisions where key=${key} order by version`;assert.equal(rows.length,2);assert.equal(rows[0].record.active,false);
  const [d]=await admin`select record from catalogue_hub_private.decisions where key=${key} and version=1`;assert.equal(d.record.decision,'approve');
  const crmIngress=createCatalogueIngress({channel,authenticate,store,reportError:store.reportError,loadSnapshot:createCrmSnapshotLoader({readTables:async()=>syntheticCrmTables(),resolveCategory:syntheticPolicy})});
  const crmSend=()=>crmIngress({authorization:'robot',body:syntheticRef});
  const crmReceipt=await crmSend();assert.equal(crmReceipt.body.code,'staged');assert.equal((await crmSend()).body.code,'noop');
  const native=await exerciseNativeMyuno(admin,worker,syntheticRef,crmReceipt.body);
  const crmKey=draftKey(channel,syntheticRef.supplierId,syntheticRef.offerId);
  const [fromCrmRow]=await admin`select record from catalogue_hub_private.drafts where key=${crmKey}`;const fromCrm=fromCrmRow.record;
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
  assert.equal((await native.write({...native.request,version:2,digest:second.body.digest})).code,'revision_requires_review');
  const [nativePrior]=await admin`select name_en from public.services where id=${native.result.serviceId}`;assert.equal(nativePrior.name_en,'Owner edited draft');
  // A manual edit blocks refresh; deliberate restoration of the original
  // projection allows a new version on the same pending native row.
  await admin`update public.services set name_en=${fromCrm.draft.title.en} where id=${native.result.serviceId}`;
  const refreshed=await native.write({...native.request,version:2,digest:second.body.digest});
  assert.equal(refreshed.code,'updated');assert.equal(refreshed.serviceId,native.result.serviceId);
  assert.equal((await native.write({...native.request,version:2,digest:second.body.digest})).code,'noop');
  const [newText]=await admin`select description_en,price,currency,is_active,approval_status from public.services where id=${native.result.serviceId}`;
  assert.equal(newText.description_en,'Synthetic description');assert.equal(newText.price,null);assert.equal(newText.currency,'THB');assert.equal(newText.is_active,false);assert.equal(newText.approval_status,'pending');
  const reconcile=createCatalogueReconciliation({channel,authenticate,store,reportError:store.reportError,loadSnapshot:r=>verifiedLoader(r),readTables:readVersionTables});
  const reconcileCurrent=()=>reconcile({authorization:'robot',body:{...v2,digest:second.body.digest}});
  // Source and private queue are valid; altered native rows or receipt must
  // independently block the synchronization plan, not just owner approval.
  await admin`update public.services set availability_mode='instant' where id=${native.result.serviceId}`;
  const changedReceipt=await reconcileCurrent();
  assert.equal(changedReceipt.status,409);assert.equal(changedReceipt.body.code,'readback_mismatch');assert.equal(Object.hasOwn(changedReceipt.body,'plan'),false);
  await admin`update public.services set availability_mode='request' where id=${native.result.serviceId}`;
  await admin`update catalogue_hub_private.native_receipts set version=1 where key=${crmKey}`;
  assert.equal((await reconcileCurrent()).body.code,'readback_mismatch');
  await admin`update catalogue_hub_private.native_receipts set version=2 where key=${crmKey}`;
  const receipt=await reconcileCurrent();
  assert.equal(receipt.body.code,'verified');assert.equal(receipt.body.plan.version,2);
  const ownerReview=createCatalogueReview({channel,authenticate,store,verifyReady:createSourceReviewVerifier(r=>verifiedLoader(r)),secret:Buffer.alloc(32,9),clock:()=>proof.now,requireNativeReadback:true});
  // A valid private draft and source proof are insufficient if the actual
  // native service or its receipt differs from the reviewed revision.
  await admin`update public.services set availability_mode='instant' where id=${native.result.serviceId}`;
  assert.equal((await ownerReview.status({authorization:'owner',body:v2})).body.code,'needs_data');
  assert.equal((await ownerReview.issue({authorization:'owner',body:v2})).status,409);
  await admin`update public.services set availability_mode='request' where id=${native.result.serviceId}`;
  const nativeToken=await ownerReview.issue({authorization:'owner',body:v2});
  assert.equal(nativeToken.status,200);
  await admin`update public.providers set commission_rate=12 where id=${native.result.providerId}`;
  assert.equal((await ownerReview.decide({authorization:'owner',body:{...v2,token:nativeToken.body.token,decision:'approve'}})).body.code,'not_ready');
  assert.equal((await admin`select record from catalogue_hub_private.decisions where key=${crmKey} and version=2`).length,0);
  await admin`update public.providers set commission_rate=null where id=${native.result.providerId}`;
  await admin`update catalogue_hub_private.native_receipts set version=1 where key=${crmKey}`;
  assert.equal((await ownerReview.status({authorization:'owner',body:v2})).body.code,'needs_data');
  await admin`update catalogue_hub_private.native_receipts set version=2 where key=${crmKey}`;
  assert.equal((await ownerReview.status({authorization:'owner',body:v2})).body.code,'ready');
  const http=createCatalogueOwnerHttp({channel,review:ownerReview});
  const request=async body=>{const response=await http(new Request('http://127.0.0.1/review',{method:'POST',headers:{Authorization:'owner','Content-Type':'application/json'},body:JSON.stringify(body)}));if(!response.ok)throw Error('review_unavailable');return response.json()};
  const client=createOwnerReviewClient({channel,ref:v2,request});
  const shown=await client.inspect();assert.equal(shown.code,'ready');assert.equal(shown.digest,second.body.digest);
  assert.ok(shown.details.some(x=>x.value==='1100.5'));assert.doesNotMatch(JSON.stringify(shown),/supplier@example.invalid/);
  if(process.env.CATALOGUE_HUB_BROWSER==='1'){
   await exerciseOwnerBrowser({http,channel,ref:v2,withdraw:async()=>{versionTables[0][1][15]='revoked'}});
  }else{
   const result=await client.decide(shown,'approve');assert.equal(result.code,'approved');assert.equal(result.publicationAllowed,false);
   assert.equal((await client.inspect()).code,'approved');
  }
  // Source withdrawal invalidates eligibility without deleting the historic decision.
  // Supplier-wide withdrawal must invalidate existing approval even if the offer still says Approved.
  versionTables[0][1][15]='revoked';
  assert.equal((await ownerReview.status({authorization:'owner',body:v2})).body.code,'approval_invalidated');
  await assert.rejects(client.decide(shown,'approve'));
  assert.equal((await client.inspect()).code,'approval_invalidated');
  const [priorCrm]=await admin`select record from catalogue_hub_private.revisions where key=${crmKey} and version=1`;
  assert.equal(priorCrm.record.draft.sourceState,'observed');
  const [decisionHistory]=await admin`select record from catalogue_hub_private.decisions where key=${crmKey} and version=2`;assert.equal(decisionHistory.record.decision,'approve');
  versionTables[1][1][23]=3;versionTables[6][1][1]=3;
  const v3={...syntheticRef,version:3};
  const thirdIngress=createCatalogueIngress({channel,authenticate,store,reportError:store.reportError,loadSnapshot:observedLoader});
  const third=await thirdIngress({authorization:'robot',body:v3});assert.equal(third.body.code,'staged');
  assert.equal((await native.write({...native.request,version:3,digest:third.body.digest})).code,'revision_requires_review');
  const [nativeHistory]=await admin`select version,digest from catalogue_hub_private.native_receipts where service_id=${native.result.serviceId}`;
  assert.equal(Number(nativeHistory.version),2);assert.equal(nativeHistory.digest,second.body.digest);
  await admin`update catalogue_hub_private.principals set active=false where actor_id='robot'`;assert.equal((await send({...ref,version:2})).status,403);
 }finally{await worker.end();await admin.end()}
});
