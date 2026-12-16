// Isolated application HTTP runtime; deliberately not registered by server.ts.
import express from 'express';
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
