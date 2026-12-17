import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createFirestoreEmulatorCatalogueStore} from './catalogue-store.firestore.mjs';
import {readCatalogueIdentity,createCatalogueOwnerAuthenticator} from '../server/catalogueHubIdentity.mjs';
import {createCatalogueIngress,makeServiceAuthenticator,draftKey} from './catalogue-ingress.mjs';
import {createCatalogueReview} from './catalogue-review.mjs';
import {createCatalogueOwnerHttp} from './catalogue-owner-http.mjs';
import {createCrmSnapshotLoader} from './catalogue-crm-loader.mjs';
import {createSourceReviewVerifier} from './catalogue-verification.mjs';
import {syntheticCrmTables,syntheticRef,syntheticPolicy} from './catalogue-crm-fixture.mjs';
import {syntheticVerification} from './catalogue-verification-fixture.mjs';

const projectId='demo-catalogue-hub',channel='oss';
const loopback=v=>/^(127\.0\.0\.1|localhost):\d+$/.test(v??'');
test('Firebase Auth emulator identity to private owner HTTP: revocation, role scope, decision readback',async()=>{
 const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
 assert.ok(loopback(host)&&loopback(process.env.FIRESTORE_EMULATOR_HOST),'isolated Auth and Firestore emulators required');
 const app=initializeApp({projectId},'catalogue-hub-real-auth');
 const auth=getAuth(app),db=getFirestore(app),suffix=String(Date.now());
 const owner='auth-owner-'+suffix,guest='auth-guest-'+suffix,unverified='auth-unverified-'+suffix,robot='auth-robot-'+suffix;
 const users=[owner,guest,unverified];
 const password='SyntheticTestPassword1!';
 async function login(uid,verified){
  const email=uid+'@example.invalid';
  await auth.createUser({uid,email,password,emailVerified:verified});
  const response=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.equal(response.status,200);
  const data=await response.json();assert.equal(typeof data.idToken,'string');
  return 'Bearer '+data.idToken;
 }
 try{
  const ownerToken=await login(owner,true),guestToken=await login(guest,true),unverifiedToken=await login(unverified,false);
  assert.equal((await readCatalogueIdentity(auth,ownerToken)).uid,owner);
  assert.equal(await readCatalogueIdentity(auth,unverifiedToken),null);
  assert.equal(await readCatalogueIdentity(auth,'Bearer fabricated'),null);
  // Guest deliberately receives a native ACL and active platform role but
  // remains outside the explicit owner allowlist. Neither condition alone suffices.
  for(const uid of users){
   await db.doc('admins/'+uid).set({active:true});
   await db.doc('catalogueHubPrincipals/'+uid).set({active:true,roles:['review'],channels:[channel],suppliers:['TEST']});
  }
  await db.doc('catalogueHubPrincipals/'+robot).set({active:true,roles:['intake'],channels:[channel],suppliers:['TEST']});
  const store=createFirestoreEmulatorCatalogueStore(db,{projectId,channel});
  const tables=syntheticCrmTables(),ref={...syntheticRef,offerId:'AUTH-'+suffix,version:1};
  tables[1][1][0]=ref.offerId;for(const t of tables[2].slice(1))t[1]=ref.offerId;tables[6][1][0]=ref.offerId;
  const loadObserved=createCrmSnapshotLoader({readTables:async()=>structuredClone(tables),resolveCategory:syntheticPolicy});
  const proof=await syntheticVerification({channel,ref,loadObserved});
  const serviceToken='SyntheticOnly_'+suffix+'A'.repeat(48);
  const intakeAuth=makeServiceAuthenticator({tokenHash:createHash('sha256').update(serviceToken).digest('hex'),principalId:robot});
  const intake=createCatalogueIngress({channel,authenticate:intakeAuth,store,loadSnapshot:proof.load,reportError:store.reportError});
  assert.equal((await intake({authorization:ownerToken,body:ref})).status,401);
  const staged=await intake({authorization:'Bearer '+serviceToken,body:ref});
  assert.equal(staged.body.code,'staged');assert.equal(staged.body.missingCount,0);
  const ownerAuth=createCatalogueOwnerAuthenticator({auth,ownerUids:()=>[owner,unverified],isAdmin:async u=>(await db.doc('admins/'+u.uid).get()).get('active')===true});
  const review=createCatalogueReview({channel,authenticate:ownerAuth,store,verifyReady:createSourceReviewVerifier(proof.load),secret:Buffer.alloc(32,11),clock:()=>proof.now});
  const http=createCatalogueOwnerHttp({channel,review});
  const send=(authorization,body)=>http(new Request('http://127.0.0.1/review',{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(body)}));
  const status={action:'status',...ref};
  for(const denied of [guestToken,unverifiedToken,'Bearer '+serviceToken,'Bearer forged'])assert.equal((await send(denied,status)).status,401);
  const shown=await send(ownerToken,status);assert.equal(shown.status,200);
  const ready=await shown.json();assert.equal(ready.code,'ready');assert.equal(ready.digest,staged.body.digest);
  const issued=await send(ownerToken,{action:'issue',...ref,expectedDigest:ready.digest});assert.equal(issued.status,200);
  const {token}=await issued.json();const decision={action:'decide',...ref,expectedDigest:ready.digest,token,decision:'approve'};
  // Even with a valid, issued token and a remaining catalogue ACL, revocation
  // of platform role fails. Also test the transaction's own independent role check.
  await db.doc('admins/'+owner).update({active:false});
  assert.equal((await send(ownerToken,decision)).status,401);
  const key=draftKey(channel,ref.supplierId,ref.offerId);
  assert.equal(await store.transact({key,actorId:owner,supplierId:'TEST',role:'review'},tx=>tx.authorized),false);
  assert.equal((await db.doc('catalogueHubDrafts/'+key+'/decisions/1').get()).exists,false);
  await db.doc('admins/'+owner).update({active:true});
  const saved=await send(ownerToken,decision);assert.equal(saved.status,200);assert.equal((await saved.json()).code,'approved');
  assert.equal((await db.doc('catalogueHubDrafts/'+key+'/decisions/1').get()).get('actorId'),owner);
  await auth.updateUser(owner,{disabled:true});
  assert.equal(await readCatalogueIdentity(auth,ownerToken),null);
  assert.equal((await send(ownerToken,status)).status,401);
  assert.equal((await db.doc('catalogueHubDrafts/'+key).get()).get('active'),false);
  console.log('CATALOGUE_FIREBASE_AUTH_E2E_PASS verified user, owner allowlist, transaction role, decision, disabled user');
 }finally{await Promise.allSettled(users.map(uid=>auth.deleteUser(uid)));await deleteApp(app)}
});
