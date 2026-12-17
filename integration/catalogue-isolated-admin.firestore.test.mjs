import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import express from 'express';
import {build} from 'esbuild';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {registerIsolatedCatalogueHubRuntime} from '../server/catalogueHubIsolatedRuntime.mjs';
import {draftKey} from './catalogue-ingress.mjs';
import {createCrmSnapshotLoader} from './catalogue-crm-loader.mjs';
import {syntheticCrmTables,syntheticRef,syntheticPolicy} from './catalogue-crm-fixture.mjs';
import {syntheticVerification} from './catalogue-verification-fixture.mjs';

test('isolated application admin HTTP and browser with real emulator identities',async()=>{
 const host=process.env.FIREBASE_AUTH_EMULATOR_HOST;
 assert.equal(process.env.CATALOGUE_HUB_TEST_ONLY,'1');
 assert.match(host??'',/^(127\.0\.0\.1|localhost):\d+$/);
 assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^(127\.0\.0\.1|localhost):\d+$/);
 const app=initializeApp({projectId:'demo-catalogue-hub'},'catalogue-http-runtime');
 const auth=getAuth(app),db=getFirestore(app),suffix=String(Date.now());
 const owner='http-owner-'+suffix,guest='http-guest-'+suffix,robot='http-robot-'+suffix;
 const ref={...syntheticRef,offerId:'HTTP-'+suffix},key=draftKey('oss',ref.supplierId,ref.offerId);
 const tables=syntheticCrmTables();tables[1][1][0]=ref.offerId;for(const t of tables[2].slice(1))t[1]=ref.offerId;tables[6][1][0]=ref.offerId;
 const readTables=async()=>structuredClone(tables),loadObserved=createCrmSnapshotLoader({readTables,resolveCategory:syntheticPolicy});
 const proof=await syntheticVerification({channel:'oss',ref,loadObserved});
 const serviceToken='SyntheticOnly_'+suffix+'A'.repeat(48),bearer='Bearer '+serviceToken;
 const expressApp=express();let server,browser;
 const login=async uid=>{
  const email=uid+'@example.invalid',password='SyntheticTestPassword1!';
  await auth.createUser({uid,email,password,emailVerified:true});
  const r=await fetch('http://'+host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=synthetic',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});
  assert.equal(r.status,200);return 'Bearer '+(await r.json()).idToken;
 };
 const publicRef=db.doc('serviceProviders/synthetic-http-'+suffix);
 const sentinel={approvalStatus:'approved',priceAmount:123,priceRate:'$123 / Visit',name:'Synthetic existing publication'};
 try{
  const ownerToken=await login(owner),guestToken=await login(guest);
  for(const uid of [owner,guest]){
   await db.doc('admins/'+uid).set({active:true});
   await db.doc('catalogueHubPrincipals/'+uid).set({active:true,roles:['review'],channels:['oss'],suppliers:['TEST']});
  }
  await db.doc('catalogueHubPrincipals/'+robot).set({active:true,roles:['intake'],channels:['oss'],suppliers:['TEST']});
  await publicRef.set(sentinel);
  const counts=()=>Promise.all(['serviceProviders','catalogOfferings'].map(n=>db.collection(n).get().then(x=>x.size)));
  const before=await counts();
  registerIsolatedCatalogueHubRuntime(expressApp,{firebaseApp:app,ownerUids:()=>[owner],serviceTokenHash:createHash('sha256').update(serviceToken).digest('hex'),servicePrincipalId:robot,loadSnapshot:proof.load,readTables,reviewSecret:Buffer.alloc(32,13),clock:()=>proof.now});
  if(process.env.CATALOGUE_HUB_BROWSER==='1'){
   const source="import React from 'react';import {createRoot} from 'react-dom/client';import CatalogueHubAdmin from './src/components/CatalogueHubAdmin.tsx';createRoot(document.getElementById('root')).render(<CatalogueHubAdmin user={{getIdToken:async()=>window.__syntheticToken}}/>);";
   const bundle=await build({stdin:{contents:source,resolveDir:process.cwd(),sourcefile:'catalogue-http-browser.tsx',loader:'tsx'},bundle:true,write:false,platform:'browser',format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},logLevel:'silent'});
   expressApp.get('/__catalogue-test',(_req,res)=>res.set('Cache-Control','no-store').type('html').send('<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script src="/__catalogue-test.js"></script></body></html>'));
   expressApp.get('/__catalogue-test.js',(_req,res)=>res.set('Cache-Control','no-store').type('application/javascript').send(bundle.outputFiles[0].text));
  }
  await new Promise((resolve,reject)=>{server=expressApp.listen(0,'127.0.0.1',resolve);server.once('error',reject)});
  const origin='http://127.0.0.1:'+server.address().port,prefix=origin+'/api/admin/catalogue-hub';
  const get=authorization=>fetch(prefix,{headers:{Authorization:authorization}});
  const post=(path,authorization,body)=>fetch(prefix+'/'+path,{method:'POST',headers:{Authorization:authorization,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await get(guestToken)).status,403);
  assert.equal((await post('ingest',ownerToken,ref)).status,401);
  assert.equal((await post('ingest',bearer,{...ref,supplierId:'OTHER'})).status,403);
  assert.equal((await post('ingest',bearer,{...ref,draft:{active:true}})).status,400);
  const large=await post('ingest',bearer,{...ref,extra:'x'.repeat(10000)});assert.equal(large.status,413);assert.match(large.headers.get('cache-control'),/no-store/);
  const first=await post('ingest',bearer,ref);assert.equal(first.status,200);
  const staged=await first.json();assert.equal(staged.code,'staged');assert.equal(staged.missingCount,0);
  assert.equal((await (await post('ingest',bearer,ref)).json()).code,'noop');
  const receipt=await post('reconcile',bearer,{...ref,digest:staged.digest});
  assert.equal(receipt.status,200);assert.equal((await receipt.json()).plan.key,key);
  tables[1][1][5]='Changed synthetic source without version';
  const conflict=await post('ingest',bearer,ref);assert.equal(conflict.status,409);assert.equal((await conflict.json()).code,'conflict');
  tables[1][1][5]='Source programme';
  assert.ok((await db.collection('catalogueHubFailures').where('key','==',key).get()).docs.some(d=>d.get('code')==='conflict'));
  const overview=await get(ownerToken);assert.equal(overview.status,200);assert.match(overview.headers.get('cache-control'),/no-store/);
  const list=await overview.json();assert.equal(list.nativeReviewAvailable,true);assert.equal(list.offers.length,1);
  assert.equal(list.offers[0].id,ref.offerId);assert.equal(list.offers[0].tariffs[0].price,1100.5);
  assert.doesNotMatch(JSON.stringify(list),/supplier@example.invalid|example.invalid\/private/);
  await db.doc('catalogueHubPrincipals/'+owner).update({suppliers:['OTHER']});
  assert.deepEqual((await (await get(ownerToken)).json()).offers,[]);
  const status={action:'status',...ref};
  assert.equal((await post('review',ownerToken,status)).status,403);
  await db.doc('catalogueHubPrincipals/'+owner).update({suppliers:['TEST']});
  const ready=await (await post('review',ownerToken,status)).json();assert.equal(ready.code,'ready');assert.equal(ready.digest,staged.digest);
  const issued=await (await post('review',ownerToken,{action:'issue',...ref,expectedDigest:ready.digest})).json();
  await db.doc('admins/'+owner).update({active:false});
  assert.equal((await post('review',ownerToken,{action:'decide',...ref,expectedDigest:ready.digest,token:issued.token,decision:'approve'})).status,401);
  assert.equal((await db.doc('catalogueHubDrafts/'+key+'/decisions/1').get()).exists,false);
  await db.doc('admins/'+owner).update({active:true});
  if(process.env.CATALOGUE_HUB_BROWSER==='1'){
   const {chromium}=await import('playwright').catch(()=>import('@playwright/test'));
   browser=await chromium.launch({headless:true});
   const open=async token=>{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    await page.addInitScript(t=>{window.__syntheticToken=t},token.slice(7));
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    await page.goto(origin+'/__catalogue-test');return page;
   };
   const denied=await open(guestToken);await denied.getByRole('alert').waitFor();assert.equal(await denied.locator('details').count(),0);await denied.close();
   const page=await open(ownerToken);const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   const inspect=async()=>{await page.locator('details > summary').click();await page.getByRole('button',{name:'Проверить нативную версию',exact:true}).click()};
   await inspect();await page.getByText('Готово к утверждению · oss · v1',{exact:true}).waitFor();
   await page.getByText('1100.5',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Утвердить эту версию',exact:true}).click();
   await page.getByText('Утверждено · не опубликовано · oss · v1',{exact:true}).waitFor();
   await page.reload();await inspect();await page.getByText('Утверждено · не опубликовано · oss · v1',{exact:true}).waitFor();
   tables[0][1][14]='revoked';
   await page.getByRole('button',{name:'Проверить нативную версию',exact:true}).click();
   await page.getByText('Утверждение утратило силу · oss · v1',{exact:true}).waitFor();
   assert.equal(await page.getByRole('button',{name:'Утвердить эту версию',exact:true}).count(),0);
   assert.deepEqual(errors,[]);
  }else{
   const saved=await post('review',ownerToken,{action:'decide',...ref,expectedDigest:ready.digest,token:issued.token,decision:'approve'});
   assert.equal(saved.status,200);assert.equal((await saved.json()).code,'approved');tables[0][1][14]='revoked';
  }
  assert.equal((await (await post('review',ownerToken,status)).json()).code,'approval_invalidated');
  assert.equal((await db.doc('catalogueHubDrafts/'+key+'/decisions/1').get()).get('decision'),'approve');
  assert.equal((await db.doc('catalogueHubDrafts/'+key).get()).get('active'),false);
  assert.deepEqual((await publicRef.get()).data(),sentinel);assert.deepEqual(await counts(),before);
  console.log('CATALOGUE_ISOLATED_ADMIN_HTTP_PASS');
 }finally{
  if(browser)await browser.close();
  if(server)await new Promise(resolve=>server.close(resolve));
  await Promise.allSettled([auth.deleteUser(owner),auth.deleteUser(guest),publicRef.delete()]);await deleteApp(app);
 }
});


test('source-driven supplier sync stages private drafts, reports partial receipts and denies withdrawn intake',async()=>{
 const host=process.env.FIRESTORE_EMULATOR_HOST;
 assert.match(host??'',/^(127\.0\.0\.1|localhost):\d+$/);
 const app=initializeApp({projectId:'demo-catalogue-hub'},'catalogue-supplier-sync');
 const db=getFirestore(app),suffix=String(Date.now()),supplier='SYNC-'+suffix,robot='sync-robot-'+suffix;
 const first='SYNC-A-'+suffix,second='SYNC-B-'+suffix;
 const tables=syntheticCrmTables();
 tables[0][1][0]=supplier;tables[1][1][0]=first;tables[1][1][1]=supplier;
 for(const row of tables[2].slice(1))row[1]=first;
 tables[3][1][1]=supplier;tables[4][1][1]=supplier;tables[5][1][0]=supplier;
 tables[6][1][0]=first;tables[6][1][2]=supplier;
 const offer=structuredClone(tables[1][1]);offer[0]=second;offer[3]='Second synthetic service';tables[1].push(offer);
 const rate=structuredClone(tables[2][1]);rate[0]='T-SYNC-B';rate[1]=second;tables[2].push(rate);
 // No sync row for the second offer: native staging succeeds, receipt cannot.
 let reads=0,withdrawOnRead=false;
 const grant=db.doc('catalogueHubPrincipals/'+robot);
 const readTables=async()=>{reads++;if(withdrawOnRead){withdrawOnRead=false;await grant.update({active:false})}return structuredClone(tables)};
 const loadSnapshot=createCrmSnapshotLoader({readTables,resolveCategory:syntheticPolicy});
 const token='SyntheticSync_'+suffix+'A'.repeat(48),authorization='Bearer '+token;
 const expressApp=express();let server;
 const keys=[first,second].map(id=>draftKey('oss',supplier,id));
 const sentinelRef=db.doc('serviceProviders/synthetic-sync-'+suffix);
 const sentinel={approvalStatus:'approved',priceAmount:123,priceRate:'$123 / Visit'};
 try{
  await grant.set({active:true,roles:['intake'],channels:['oss'],suppliers:[supplier]});
  await sentinelRef.set(sentinel);
  const counts=()=>Promise.all(['serviceProviders','catalogOfferings'].map(n=>db.collection(n).get().then(x=>x.size)));
  const before=await counts();
  registerIsolatedCatalogueHubRuntime(expressApp,{firebaseApp:app,ownerUids:()=>[],serviceTokenHash:createHash('sha256').update(token).digest('hex'),servicePrincipalId:robot,loadSnapshot,readTables,reviewSecret:Buffer.alloc(32,14),clock:()=>Date.parse('2026-12-15T06:00:00Z')});
  await new Promise((resolve,reject)=>{server=expressApp.listen(0,'127.0.0.1',resolve);server.once('error',reject)});
  const url='http://127.0.0.1:'+server.address().port+'/api/admin/catalogue-hub/sync';
  const post=(body,bearer=authorization)=>fetch(url,{method:'POST',headers:{Authorization:bearer,'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await post({supplierId:supplier},'Bearer invalid')).status,401);
  assert.equal((await post({supplierId:'OTHER'})).status,403);
  assert.equal((await post({supplierId:supplier,offerId:first})).status,400);
  assert.equal(reads,0);
  const r=await post({supplierId:supplier});assert.equal(r.status,200);
  const body=await r.json();assert.equal(body.code,'partial');assert.equal(body.verified,1);assert.equal(body.nextAfterOfferId,null);
  assert.deepEqual(body.results.map(x=>[x.offerId,x.stage,x.receipt]),[[first,'staged','verified'],[second,'staged','stale']]);
  for(const key of keys){const record=(await db.doc('catalogueHubDrafts/'+key).get()).data();assert.equal(record.visibility,'private');assert.equal(record.active,false);assert.equal(record.publicationAllowed,false);assert.ok(record.missing.length>0)}
  assert.doesNotMatch(JSON.stringify(body),/example.invalid|supplier@example.invalid/);
  const replay=await (await post({supplierId:supplier})).json();assert.deepEqual(replay.results.map(x=>x.stage),['noop','noop']);
  for(const key of keys)assert.equal((await db.collection('catalogueHubDrafts/'+key+'/revisions').get()).size,1);
  assert.match(body.manifestDigest,/^[a-f0-9]{64}$/);
  assert.equal((await post({supplierId:supplier,afterOfferId:'MISSING'})).status,400);
  assert.equal((await post({supplierId:supplier,afterOfferId:'MISSING',manifestDigest:body.manifestDigest})).status,409);
  const continuation=await (await post({supplierId:supplier,afterOfferId:first,manifestDigest:body.manifestDigest})).json();assert.deepEqual(continuation.results.map(x=>x.offerId),[second]);
  // A genuine second page must not silently omit offers inserted before its cursor.
  for(let i=0;i<9;i++){const extra=structuredClone(offer);extra[0]='SYNC-C'+i+'-'+suffix;tables[1].push(extra)}
  const page=await (await post({supplierId:supplier})).json();assert.equal(page.results.length,10);assert.equal(page.nextAfterOfferId,page.results.at(-1).offerId);
  const cursor={supplierId:supplier,afterOfferId:page.nextAfterOfferId,manifestDigest:page.manifestDigest};
  const tail=await (await post(cursor)).json();assert.equal(tail.results.length,1);assert.equal(tail.nextAfterOfferId,null);
  const inserted=structuredClone(offer);inserted[0]='SYNC-0-'+suffix;tables[1].push(inserted);
  const outdated=await post(cursor);assert.equal(outdated.status,409);assert.equal((await outdated.json()).code,'stale_cursor');
  assert.equal((await db.doc('catalogueHubDrafts/'+draftKey('oss',supplier,inserted[0])).get()).exists,false);
  tables[1].pop();
  tables[1][1][23]=2;
  assert.equal((await post(cursor)).status,409);
  tables[1][1][23]=1;
  // Source terms may change without a declared version increment. An earlier
  // page must never be silently accepted as the same traversal in this case.
  for(const [tab,row,col,value] of [[2,1,4,1200.75],[3,1,3,15],[4,1,3,'Changed synthetic venue'],[0,1,14,'revoked'],[1,1,5,'Changed programme']]){
   const previous=tables[tab][row][col];tables[tab][row][col]=value;
   const changed=await post(cursor);assert.equal(changed.status,409);assert.equal((await changed.json()).code,'stale_cursor');
   tables[tab][row][col]=previous;
  }
  // Restoring the exact source permits an idempotent continuation.
  const restored=await (await post(cursor)).json();assert.equal(restored.results.length,1);assert.equal(restored.nextAfterOfferId,null);
  assert.ok((await db.collection('catalogueHubFailures').where('key','==',keys[1]).get()).docs.some(d=>d.get('code')==='stale'));
  await grant.update({active:false});const n=reads;
  assert.equal((await post({supplierId:supplier})).status,403);assert.equal(reads,n);
  await grant.update({active:true});withdrawOnRead=true;
  assert.equal((await post({supplierId:supplier})).status,403);
  assert.deepEqual((await sentinelRef.get()).data(),sentinel);assert.deepEqual(await counts(),before);
  console.log('CATALOGUE_SUPPLIER_SYNC_PASS');
 }finally{
  if(server)await new Promise(resolve=>server.close(resolve));
  await Promise.allSettled([grant.delete(),sentinelRef.delete()]);await deleteApp(app);
 }
});
