import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, setDoc, getDocsFromServer } from 'firebase/firestore';

test('CSV -> authenticated Firestore writes, interrupted chunk, retry and journal integrity', async () => {
  const address = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(address || '', /^(127\.0\.0\.1|localhost):\d+$/);
  const projectId = 'demo-onestop';
  const env = await initializeTestEnvironment({projectId,firestore:{
    host:address.split(':')[0], port:Number(address.split(':')[1]), rules:readFileSync('firestore.rules','utf8')
  }});
  const file = resolve('tests', '.local-import-'+randomUUID()+'.mjs');
  const uid = 'supplier_test';
  const db = env.authenticatedContext(uid,{email_verified:true,email:'seller@example.test'}).firestore();
  // Bind only the Firebase client to an authenticated rules emulator, keeping the real writer and SDK.
  globalThis.importTestClient = {db,auth:{currentUser:{uid}}};
  try {
    await build({stdin:{contents:"export * from './src/services/unitImport';export * from './src/domain/unitImport'",resolveDir:process.cwd()},
      platform:'node',bundle:true,format:'esm',packages:'external',outfile:file,
      plugins:[{name:'local-only',setup(b){
        b.onResolve({filter:/^\.\.\/firebase$/},()=>({path:'client',namespace:'local'}));
        b.onLoad({filter:/.*/,namespace:'local'},()=>({contents:
          'export const {auth,db}=globalThis.importTestClient;export const OperationType={};export function handleFirestoreError(e){throw e}'}));
      }}]});
    const api = await import(pathToFileURL(file).href);
    for (const n of [100,1000,10000]) {
      const propertyId='project_'+randomUUID();
      const path='properties/'+propertyId;
      await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),path),{id:propertyId,ownerId:uid,approvalStatus:'approved'}));
      const csv=Array.from({length:n},(_,i)=>'A'+i+',available,120000').join('\n');
      const start=Date.now();
      const {rows,errors}=api.prepareImportRows(api.parseDelimited(csv),{code:0,status:1,price:2});
      assert.deepEqual(errors,[]);
      const batches=api.importBatches(api.diffUnits(rows,{existing:[],heldUnitIds:new Set(),allowNew:true,updateDetails:false}));
      for(const diff of batches){
        const input={diff,propertyId,ownerId:uid,sourceLabel:'demo',existing:[],confirmedUnitIds:[],skipPriceJumps:true};
        if(n===1000) await assert.rejects(api.applyUnitImport({...input,onProgress:()=>{throw Error('interrupted')}}),/interrupted/);
        const result=await api.applyUnitImport(input);
        assert.equal(result.written,diff.changes.length);
      }
      const units=await getDocsFromServer(collection(db,path+'/units'));
      const log=await getDocsFromServer(collection(db,path+'/imports'));
      assert.equal(units.size,n);
      assert.equal(new Set(units.docs.map(row=>row.get('unitCode'))).size,n);
      assert.ok(units.docs.every(row=>row.get('offers')[0].price===120000));
      assert.equal(log.docs.reduce((count,row)=>count+row.get('counts').new,0),n);
      console.log(JSON.stringify({persisted:n,journal:log.size,elapsedMs:Date.now()-start}));
    }
  } finally {
    delete globalThis.importTestClient;
    try {unlinkSync(file)} catch {}
    await env.cleanup();
  }
});
