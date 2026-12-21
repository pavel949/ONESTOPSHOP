// Runs only against a dedicated local Firebase Emulator Suite. See 51-client.md.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { connectStorageEmulator, getStorage, getBytes, ref } from 'firebase/storage';
import { doc, setDoc, getDocFromServer, Timestamp, collection, getDocsFromServer } from 'firebase/firestore';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

const host = '127.0.0.1', projectId = 'demo-onestop', id = randomUUID().replaceAll('-','');
const uid = 'admin_'+id, email = uid+'@example.test', password = randomUUID();
function localPort(variable,fallback) {
  const endpoint=process.env[variable] || host+':'+fallback;
  assert.match(endpoint,/^(?:localhost|127[.]0[.]0[.]1):[0-9]{1,5}$/);
  const port=Number(endpoint.split(':')[1]);
  assert.ok(port>0 && port<=65535);
  return port;
}
const paths = {
  firestore:localPort('FIRESTORE_EMULATOR_HOST',8835),
  auth:localPort('FIREBASE_AUTH_EMULATOR_HOST',9435),
  storage:localPort('FIREBASE_STORAGE_EMULATOR_HOST',9335),
};
let api, env, db, auth, app, reply, last, origin, guest;
const artifacts = [];
const server = createServer(async(req,res) => {
  let raw = '';
  for await (const part of req) raw += part;
  last = {path:req.url, method:req.method, bearer:req.headers.authorization?.startsWith('Bearer '), body:raw && JSON.parse(raw)};
  const [status, data] = reply;
  res.writeHead(status,{'content-type':'application/json'});
  res.end(JSON.stringify(data));
});

// Retain real module code, React hooks and SDK calls. Inject only the emulator client,
// a loopback-only transport for relative paths, and Vite build constants.
async function client(prod=false, key='') {
  const file = new URL('./.client51-'+randomUUID()+'.mjs',import.meta.url);
  artifacts.push(file);
  await build({stdin:{contents:['ledgerClient','legacyMigrationService','mapsKey','paymentRails','unitImport','uploads','paymentPolicy']
    .map(name=>"export * from './src/services/"+name+"'").join(';'),resolveDir:process.cwd()},
    banner:{js:'const fetch = globalThis.client51.fetch;'},platform:'node',bundle:true,format:'esm',packages:'external',
    define:{'import.meta.env':JSON.stringify({PROD:prod,VITE_GOOGLE_MAPS_API_KEY:key})},
    outfile:fileURLToPath(file),plugins:[{name:'emulators',setup(b){
      b.onResolve({filter:/^\.\.?\/firebase$/},()=>({path:'client',namespace:'local'}));
      b.onLoad({filter:/.*/,namespace:'local'},()=>({contents:
        'export const {db,auth,app}=globalThis.client51;export const OperationType={};export function handleFirestoreError(e){throw e}'}));
    }}]});
  return import(file.href);
}

before(async () => {
  if (process.env.FIREBASE_EMULATOR_HUB) {
    const port=localPort('FIREBASE_EMULATOR_HUB',14435);
    const running=await fetch('http://'+host+':'+port+'/emulators',{redirect:'error'}).then(r=>r.json());
    for(const [service,p] of Object.entries(paths)) assert.equal(running[service]?.port,p);
  }
  env=await initializeTestEnvironment({projectId,firestore:{host,port:paths.firestore,rules:readFileSync('firestore.rules','utf8')},
    storage:{host,port:paths.storage,rules:readFileSync('storage.rules','utf8')}});
  db=env.authenticatedContext(uid,{email,email_verified:true}).firestore();
  guest=env.unauthenticatedContext().firestore();
  await seed('admins/'+uid,{active:true});
  await seed('appMeta/ledger',{serverEnforced:true});
  const authBase='http://'+host+':'+paths.auth;
  const create = await fetch(authBase+'/identitytoolkit.googleapis.com/v1/projects/'+projectId+'/accounts',{
    method:'POST',redirect:'error',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
    body:JSON.stringify({localId:uid,email,emailVerified:true,password})});
  assert.ok(create.ok,'local Auth account setup '+create.status);
  app=initializeApp({projectId,apiKey:'demo-only',storageBucket:projectId+'.appspot.com'},uid);
  auth=getAuth(app);
  connectAuthEmulator(auth,authBase,{disableWarnings:true});
  connectStorageEmulator(getStorage(app),host,paths.storage);
  await signInWithEmailAndPassword(auth,email,password);
  assert.equal(auth.currentUser.uid,uid);
  server.listen(0,host);
  await once(server,'listening');
  origin='http://'+host+':'+server.address().port;
  globalThis.client51={app,auth,db,fetch:(path,init)=>{
    assert.match(path,/^\/api\/[a-z/-]+$/);
    return fetch(origin+path,{...init,redirect:'error'});
  }};
  globalThis.window={HTMLIFrameElement:class{}};
  api=await client();
});
after(async()=>{
  server.closeAllConnections();
  server.close();
  for(const file of artifacts) rmSync(file,{force:true});
  if(app) await deleteApp(app);
  if(env) await env.cleanup();
  delete globalThis.client51;
  await new Promise(resolve=>setImmediate(resolve));
  // React may still access the host in a scheduled callback. The process is isolated.
});
const seed=(path,data)=>env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),path),data));
const read=async path=>(await getDocFromServer(doc(db,path))).data();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(predicate){
  for(let i=0;i<200;i++){if(predicate())return;await wait(25);}
  assert.fail('expected subscription state was not observed');
}
// A null-rendering React probe uses a minimal host. No DOM or browser behavior is asserted.
function hook(t,use,arg) {
  const root=createRoot({nodeType:1,nodeName:'DIV',tagName:'DIV',addEventListener(){},
    ownerDocument:{nodeType:9,addEventListener(){},defaultView:window,activeElement:null}});
  let current;
  function Probe({value}){current=use(value);return null;}
  const render=value=>flushSync(()=>root.render(createElement(Probe,{value})));
  render(arg);
  t.after(()=>root.unmount());
  return {read:()=>current,render};
}

test('136–137 ledger metadata read, cached and enforced in production',async()=>{
  const first=api.loadLedgerMode();
  assert.equal(api.loadLedgerMode(),first);
  assert.equal(await first,true);
  assert.equal(api.ledgerEnforced(),true);
  const production=await client(true);
  assert.equal(production.ledgerEnforced(),true);
  assert.equal(await production.loadLedgerMode(),true);
});
test('138 Auth emulator bearer and anonymous headers',async()=>{
  assert.ok((await api.authHeaders()).Authorization === 'Bearer '+await auth.currentUser.getIdToken());
  await signOut(auth);
  assert.deepEqual(await api.authHeaders(),{});
  await assert.rejects(api.uploadFile('kyc','doc',new File([],'file.pdf')),/Sign-in required/);
  await signInWithEmailAndPassword(auth,email,password);
});
test('139–140 settlement events, unsubscribe, incomplete and invalid responses',async()=>{
  const calls=[];
  const off=api.onSettlement((sid,result)=>calls.push([sid,result.state]));
  try {
    for(const state of ['awaiting_transfer','awaiting_payment','incomplete','escrow']){
      reply=[200,{state}];
      assert.equal((await api.settleWithLedger('chk_test')).state,state);
      assert.deepEqual(last,{path:'/api/ledger/settle',method:'POST',bearer:true,body:{sessionId:'chk_test'}});
    }
    reply=[500,{state:'escrow'}];
    assert.equal((await api.settleWithLedger('chk_test')).state,'review');
    assert.deepEqual(calls.map(c=>c[1]),['awaiting_transfer','awaiting_payment','escrow','review']);
  } finally {off();}
  await api.settleWithLedger('chk_test');
  assert.equal(calls.length,4);
  assert.equal((await api.settleWithLedger('other')).state,'client_mode');
});
test('141 redirect limited to Checkout and never navigates during tests',async()=>{
  const targets=[];
  window.location={assign:url=>targets.push(url)};
  reply=[200,{url:'https://checkout.stripe.com/c/pay/cs_test_synthetic'}];
  await api.payWithStripe('chk_test');
  assert.equal(last.path,'/api/ledger/pay');
  assert.equal(targets.length,1);
  reply=[200,{url:'https://invalid.example.test/'}];
  await assert.rejects(api.payWithStripe('chk_test'));
  assert.equal(targets.length,1);
});
test('142 refund/release/cancel require explicit confirmation',async()=>{
  for(const [action,flag] of Object.entries({refund:'refunded',release:'released','cancel-unpaid':'cancelled'})){
    reply=[200,{[flag]:true}];
    await api.settleEscrowOnServer('inv_test',action,'TEST123');
    assert.deepEqual(last,{path:'/api/ledger/'+action,method:'POST',bearer:true,body:{invoiceId:'inv_test',...(action==='refund'?{refundReference:'TEST123'}:{})}});
    reply=[200,{ok:true}];
    await assert.rejects(api.settleEscrowOnServer('inv_test',action));
  }
});
test('143 migration of stay and investment with protected replay',async()=>{
  const common={id,ownerId:uid,approvalStatus:'approved',area:'Kata',destinationId:'phuket',
    image:'fixture.jpg',description:'Synthetic listing',title:'Fixture '+id,occupancyRate:50,adr:120};
  await seed('stays/'+id,{...common,type:'villa',pricePerNight:100,pricePerMonth:1800,rating:4,amenities:[]});
  await seed('investmentProperties/'+id,{...common,purchasePrice:300000,projectedYield:6});
  const projects=new Set((await getDocsFromServer(collection(db,'properties'))).docs.map(row=>row.id));
  const pending=async(path,prefix)=>(await getDocsFromServer(collection(db,path))).docs.filter(row=>!projects.has(prefix+row.id)).length;
  const count=await pending('stays','mig_stay_')+await pending('investmentProperties','mig_inv_');
  assert.ok(count>=2);
  await assert.rejects(api.migrateLegacyListings('http://example.test'),/HTTPS cover required/);
  const first=await api.migrateLegacyListings('https://example.test');
  assert.equal(first.migrated,count);
  for(const [kind,price] of [['stay',1800],['inv',300000]]){
    const pid='mig_'+kind+'_'+id;
    const p=await read('properties/'+pid);
    assert.equal(p.image,'https://example.test/fixture.jpg');
    assert.equal(kind==='stay'?p.minPricePerMonth:p.minSalePrice,price);
    assert.equal(p.minPricePerNight,0);
    assert.equal((await getDocsFromServer(collection(db,'properties/'+pid+'/unitTypes'))).size,1);
  }
  assert.equal((await api.migrateLegacyListings()).migrated,0);
  assert.equal((await read('stays/'+id)).pricePerNight,100);
});
test('144 map key from build or server and recovery after failure',async t=>{
  const buildKey=hook(t,(await client(false,'synthetic')).useMapsApiKey);
  assert.equal(buildKey.read(),'synthetic');
  reply=[503,{}];
  const failed=hook(t,api.useMapsApiKey);
  await wait(100);
  assert.equal(failed.read(),'');
  reply=[200,{mapsApiKey:'local-key'}];
  const recovered=hook(t,api.useMapsApiKey);
  await until(()=>recovered.read()==='local-key');
});
test('145 payment rails fail closed and recover after HTTP outage',async t=>{
  reply=[503,{}];
  const failed=hook(t,api.usePaymentRails);
  await wait(100);
  assert.equal(failed.read().card,false);
  reply=[200,{paymentRails:{card:true,managerInvoice:true,directSupplier:true,bankWire:null,thbPerUsd:33,demo:true,promptPay:false}}];
  const recovered=hook(t,api.usePaymentRails);
  await until(()=>recovered.read().card===true);
});
const url='https://docs.google.com/spreadsheets/d/synthetic';
const csv='code,price\n"A,1",42', expected=[['code','price'],['A,1','42']];
test('169–170 CSV quoting, malformed workbook, file and size limit',async()=>{
  assert.deepEqual(await api.tableFromBytes(new TextEncoder().encode(csv).buffer),expected);
  assert.deepEqual(await api.tableFromFile(new File([csv],'test.csv')),expected);
  await assert.rejects(api.tableFromFile(new File([new Uint8Array(5242881)],'huge.csv')),/too_large/);
  await assert.rejects(api.tableFromBytes(new TextEncoder().encode('PKgarbage').buffer));
});
test('171 import over local transport accepts base64 and surfaces HTTP errors',async()=>{
  reply=[200,{base64:Buffer.from(csv).toString('base64')}];
  assert.deepEqual(await api.tableFromLink(url),expected);
  assert.deepEqual(last,{path:'/api/import/fetch',method:'POST',body:{url},bearer:true});
  reply=[403,{code:'forbidden'}];
  await assert.rejects(api.tableFromLink(url),/forbidden/);
});
test('172–173 source create and edit preserve owner and creation date, guest denied',async()=>{
  await seed('properties/'+id,{id,ownerId:uid,approvalStatus:'approved'});
  assert.equal(await api.fetchImportSource(id),null);
  const input={url,mapping:{code:0,price:1},priceToUsd:0,buildingId:'A'};
  await api.saveImportSource(id,uid,input);
  const first=await api.fetchImportSource(id);
  assert.equal(first.priceToUsd,1);
  assert.deepEqual(first.mapping,input.mapping);
  await api.saveImportSource(id,'changed',{...input,priceToUsd:2});
  const next=await api.fetchImportSource(id);
  assert.equal(next.ownerId,uid);
  assert.equal(next.priceToUsd,2);
  assert.ok(next.createdAt.isEqual(first.createdAt));
  await assert.rejects(getDocFromServer(doc(guest,'properties/'+id+'/importSources/main')),{code:'permission-denied'});
});
test('174 journal latest 20 records, guests denied',async()=>{
  const path='properties/'+id+'/imports';
  await env.withSecurityRulesDisabled(async ctx=>{
    const d=ctx.firestore();
    await Promise.all(Array.from({length:22},(_,i)=>setDoc(doc(d,path+'/e'+i),{id:'e'+i,appliedAt:Timestamp.fromMillis(10000+i)})));
  });
  assert.deepEqual((await api.fetchImportJournal(id)).map(x=>x.id),Array.from({length:20},(_,i)=>'e'+(21-i)));
  await assert.rejects(getDocsFromServer(collection(guest,path)),{code:'permission-denied'});
});
test('182 size units',()=>{
  assert.equal(api.formatSize(1024),'1 KB');
  assert.equal(api.formatSize(1572864),'1.5 MB');
  assert.equal(api.formatSize(0),'0 B');
});
test('183 file types and strict Storage size bounds',()=>{
  for(const kind of ['listing','attachment','kyc']){
    const max=(kind==='listing'?10:15)*1048576;
    const check=(size,type='image/png')=>api.validateUpload(kind,{size,type},false);
    assert.equal(check(max-1),null);
    assert.ok(check(max));
    assert.ok(check(0));
    assert.ok(check(1,'application/octet-stream'));
    assert.equal(check(1,'application/pdf')===null,kind!=='listing');
  }
});
test('184 authenticated upload, scope, progress and byte-for-byte verification',async()=>{
  const bytes=new TextEncoder().encode('synthetic bytes');
  for(const kind of ['listing','attachment','kyc']){
    const progress=[];
    const file=new File([bytes],'test.png',{type:'image/png'});
    const result=await api.uploadFile(kind,'sample/name',file,n=>progress.push(n));
    assert.ok(result.storagePath.includes('/'+uid+'/'));
    assert.ok(result.storagePath.includes('/sample_name/'));
    assert.equal(progress.at(-1),100);
    assert.ok(new URL(result.downloadUrl).host===host+':'+paths.storage);
    assert.deepEqual(new Uint8Array(await getBytes(ref(getStorage(app),result.storagePath))),bytes);
  }
});
test('243 payment policy snapshots, override ownership and source switch',async t=>{
  const item={id:'item_'+id,ownerId:uid};
  await seed('paymentPolicies/serviceProviders',{recipient:'supplier'});
  await seed('paymentPolicies/properties',{recipient:'platform'});
  const h=hook(t,api.usePaymentPolicy,'serviceProviders');
  await until(()=>h.read()(item)==='supplier');
  await seed('paymentPolicies/serviceProviders/items/'+item.id,{recipient:'both',ownerId:uid});
  await until(()=>h.read()(item)==='both');
  assert.equal(h.read()({...item,ownerId:'new'}),'supplier');
  h.render('properties');
  assert.equal(h.read()(item),null);
  await until(()=>h.read()(item)==='platform');
});
