// Isolated application HTTP runtime; deliberately not registered by server.ts.
import express from 'express';
import {createHash} from 'node:crypto';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createFirestoreEmulatorCatalogueStore} from '../integration/catalogue-store.firestore.mjs';
import {createCatalogueIngress,makeServiceAuthenticator} from '../integration/catalogue-ingress.mjs';
import {createCatalogueReconciliation} from '../integration/catalogue-reconcile.mjs';
import {createCatalogueReview} from '../integration/catalogue-review.mjs';
import {createCatalogueOwnerHttp} from '../integration/catalogue-owner-http.mjs';
import {createSourceReviewVerifier} from '../integration/catalogue-verification.mjs';
import {createCatalogueOwnerAuthenticator,readCatalogueIdentity} from './catalogueHubIdentity.mjs';
import {makeCatalogueHubHandler} from './catalogueHubHandler.mjs';
import {projectCatalogueQueue} from './catalogueHubQueue.mjs';
import {readCrmSupplierManifest} from '../integration/catalogue-crm-loader.mjs';

const loopback=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v??'');
export function registerIsolatedCatalogueHubRuntime(app,{firebaseApp,ownerUids,serviceTokenHash,servicePrincipalId,loadSnapshot,readTables,reviewSecret,clock}){
 if(process.env.CATALOGUE_HUB_TEST_ONLY!=='1'||firebaseApp?.options?.projectId!=='demo-catalogue-hub'||!loopback(process.env.FIRESTORE_EMULATOR_HOST)||!loopback(process.env.FIREBASE_AUTH_EMULATOR_HOST))throw Error('isolated_only');
 if(typeof ownerUids!=='function'||typeof loadSnapshot!=='function'||typeof readTables!=='function'||typeof clock!=='function')throw Error('configuration');
 const channel='oss',auth=getAuth(firebaseApp),db=getFirestore(firebaseApp);
 const store=createFirestoreEmulatorCatalogueStore(db,{projectId:'demo-catalogue-hub',channel});
 const isAdmin=async viewer=>(await db.doc('admins/'+viewer.uid).get()).get('active')===true;
 const authenticate=makeServiceAuthenticator({tokenHash:serviceTokenHash,principalId:servicePrincipalId});
 const ingress=createCatalogueIngress({channel,authenticate,loadSnapshot,store,reportError:store.reportError});
 const reconcile=createCatalogueReconciliation({channel,authenticate,loadSnapshot,readTables,store,reportError:store.reportError});
 const review=createCatalogueOwnerHttp({channel,review:createCatalogueReview({channel,authenticate:createCatalogueOwnerAuthenticator({auth,ownerUids,isAdmin}),store,verifyReady:createSourceReviewVerifier(loadSnapshot),secret:reviewSecret,clock})});
 const router=express.Router();
 router.use((req,res,next)=>{res.set('Cache-Control','private, no-store');res.set('Vary','Authorization');res.set('X-Content-Type-Options','nosniff');next()});
 router.get('/',makeCatalogueHubHandler({
  requireUser:req=>readCatalogueIdentity(auth,req.headers.authorization??''),isAdmin,ownerUids,nativeReviewAvailable:true,
  async readOffers(viewer){
   const tables=await readTables();
   const rows=projectCatalogueQueue(tables[1],tables[2].map(r=>r.slice(0,8)),tables[3].map(r=>r.slice(0,6)),channel);
   return db.runTransaction(async tx=>{
    const admin=(await tx.get(db.doc('admins/'+viewer.uid))).data();
    const grant=(await tx.get(db.doc('catalogueHubPrincipals/'+viewer.uid))).data();
    if(admin?.active!==true||grant?.active!==true||!Array.isArray(grant.roles)||!grant.roles.includes('review')||!Array.isArray(grant.channels)||!grant.channels.includes(channel)||!Array.isArray(grant.suppliers))return [];
    return rows.filter(row=>grant.suppliers.includes(row.supplierId));
   });
  }
 }));
 const parse=express.json({limit:'8kb',strict:true,inflate:false});
 const jsonOnly=(req,res,next)=>{
  if(!req.headers.authorization)return res.status(401).json({code:'unauthorized'});
  if(!/^application\/json(?:\s*;.*)?$/i.test(req.headers['content-type']??''))return res.status(415).json({code:'invalid_content_type'});
  next();
 };
 const service=fn=>async(req,res)=>{
  try{const result=await fn({authorization:req.headers.authorization,body:req.body});return res.status(result.status).json(result.body)}
  catch{return res.status(503).json({code:'unavailable'})}
 };
 router.post('/ingest',jsonOnly,parse,service(ingress));
 router.post('/reconcile',jsonOnly,parse,service(reconcile));
 // Source-driven, bounded private sync. An intake identity may discover only
 // its explicitly granted supplier. No caller-supplied prices, offers, or rights.
 const id=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/.test(v);
 const intakeAllowed=async(actor,supplierId)=>db.runTransaction(async tx=>{
  const g=(await tx.get(db.doc('catalogueHubPrincipals/'+actor.id))).data();
  return g?.active===true&&Array.isArray(g.roles)&&g.roles.includes('intake')&&Array.isArray(g.channels)&&g.channels.includes(channel)&&Array.isArray(g.suppliers)&&g.suppliers.includes(supplierId);
 });
 router.post('/sync',jsonOnly,parse,service(async({authorization,body})=>{
  const respond=(status,code,extra={})=>({status,body:{code,...extra}});
  const actor=await authenticate(authorization);
  if(!actor)return respond(401,'unauthorized');
  if(!body||Object.getPrototypeOf(body)!==Object.prototype||!id(body.supplierId)||
    Object.keys(body).some(k=>!['supplierId','afterOfferId','manifestDigest'].includes(k))||
    Object.hasOwn(body,'afterOfferId')!==Object.hasOwn(body,'manifestDigest')||
    Object.hasOwn(body,'afterOfferId')&&(!id(body.afterOfferId)||typeof body.manifestDigest!=='string'||!/^[a-f0-9]{64}$/.test(body.manifestDigest)))return respond(400,'invalid_reference');
  const {supplierId,afterOfferId,manifestDigest}=body;
  const digestOf=manifest=>createHash('sha256').update(JSON.stringify({channel,supplierId,manifest})).digest('hex');
  if(!await intakeAllowed(actor,supplierId))return respond(403,'forbidden');
  let manifest;
  try{
   const a=readCrmSupplierManifest(await readTables(),supplierId);
   manifest=readCrmSupplierManifest(await readTables(),supplierId);
   if(digestOf(a)!==digestOf(manifest))throw Error('source_changed');
  }catch{
   try{await store.reportError({channel,key:null,code:'source_unavailable'})}catch{return respond(503,'journal_unavailable')}
   return respond(503,'source_unavailable');
  }
  if(!await intakeAllowed(actor,supplierId))return respond(403,'forbidden');
  const {refs}=manifest;
  const currentManifest=digestOf(manifest);
  if(afterOfferId!==undefined&&manifestDigest!==currentManifest)return respond(409,'stale_cursor');
  const start=afterOfferId===undefined?0:refs.findIndex(r=>r.offerId===afterOfferId)+1;
  if(afterOfferId!==undefined&&start===0)return respond(409,'stale_cursor');
  const page=refs.slice(start,start+10),results=[];
  for(const ref of page){
   const staged=await ingress({authorization,body:ref});
   if([401,403].includes(staged.status))return respond(403,'forbidden');
   if(staged.status!==200){results.push({offerId:ref.offerId,version:ref.version,stage:staged.body.code,receipt:'not_verified'});continue}
   const receipt=await reconcile({authorization,body:{...ref,digest:staged.body.digest}});
   if([401,403].includes(receipt.status))return respond(403,'forbidden');
   results.push({offerId:ref.offerId,version:ref.version,stage:staged.body.code,receipt:receipt.body.code});
  }
  if(!await intakeAllowed(actor,supplierId))return respond(403,'forbidden');
  // A page can commit private drafts before the source changes. Never claim a
  // complete traversal on a different manifest; restarting is idempotent.
  let finalManifest;
  try{finalManifest=digestOf(readCrmSupplierManifest(await readTables(),supplierId))}
  catch{
   try{await store.reportError({channel,key:null,code:'source_unavailable'})}catch{return respond(503,'journal_unavailable')}
   return respond(503,'source_unavailable');
  }
  if(!await intakeAllowed(actor,supplierId))return respond(403,'forbidden');
  if(finalManifest!==currentManifest)return respond(409,'stale_cursor');
  const next=start+page.length<refs.length?page.at(-1).offerId:null;
  // A verified receipt is a readback plan only; no Sheets write or publication.
  const verified=results.filter(r=>r.receipt==='verified').length;
  return respond(200,verified===results.length?'processed_page':'partial',{results,verified,nextAfterOfferId:next,manifestDigest:currentManifest});
 }));
 router.post('/review',jsonOnly,parse,async(req,res)=>{
  try{
   const result=await review(new Request('http://127.0.0.1/review',{method:'POST',headers:{Authorization:req.headers.authorization,'Content-Type':'application/json'},body:JSON.stringify(req.body)}));
   return res.status(result.status).json(await result.json());
  }catch{return res.status(503).json({code:'unavailable'})}
 });
 router.use((err,req,res,next)=>{
  if(res.headersSent)return next(err);
  return res.status(err?.type==='entity.too.large'?413:400).json({code:'invalid_reference'});
 });
 app.use('/api/admin/catalogue-hub',router);
}
