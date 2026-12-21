// Local Firestore SDK only. Each role uses a separately instantiated service bundle.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, writeBatch, collection, getDocsFromServer } from 'firebase/firestore';

const ownerId = 'seller_' + randomUUID(), operatorId = 'operator_' + randomUUID();
let env, role, owner, second, guest, operator;
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(host, /^(localhost|127\.0\.0\.1):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: { host: '127.0.0.1', port: Number(host.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') },
  });
  const out = await build({
    stdin: { resolveDir: process.cwd(), contents: `
      export * from './src/services/unitListings';
      export {applyUnitImport} from './src/services/unitImport';
      export {fetchPropertyStructure} from './src/services/propertyStructure';
      export {prepareImportRows,parseDelimited,diffUnits} from './src/domain/unitImport';
      export {buildListingBody} from './src/domain/unitListing';
      export {bulkUnitId} from './src/domain/bulkUnits';
      export {fingerprint} from './src/domain/intent';
      export {bind} from './src/firebase';` },
    platform:'node', format:'esm', write:false, bundle:true,
    plugins:[{ name:'demo-clients', setup(b) {
      b.onResolve({filter:/^firebase\/firestore$/}, () => ({path:import.meta.resolve('firebase/firestore'),external:true}));
      b.onLoad({filter:/[/\\]src[/\\]firebase(Errors)?\.ts$/}, () => ({contents:`
        export let db,auth;
        export const OperationType={};
        export function isBootstrappedAdmin(){return false}
        export function bind(store,uid){db=store;auth={currentUser:uid?{uid}:null}}
        export function handleFirestoreError(e){throw e}
      `}));
    }}],
  });
  const url='data:text/javascript;base64,'+Buffer.from(out.outputFiles[0].text+'\n//# sourceURL=units53.mjs').toString('base64');
  role=async uid => {
    const db = (uid ? env.authenticatedContext(uid,{email_verified:true,email:'demo@example.test'}) : env.unauthenticatedContext()).firestore();
    const api = await import(url+'#'+randomUUID());
    api.bind(db,uid);
    return {...api,db};
  };
  [owner,second,guest,operator]=await Promise.all([ownerId,ownerId,null,operatorId].map(role));
});
after(async()=>env?.cleanup());

function body(propertyId,unitCode,areaSqm=40) {
  const result=owner.buildListingBody({uid:ownerId,propertyId,propertyClass:'condo',input:{
    unitCode,areaSqm,bedrooms:1,bathrooms:1,floor:12,salePrice:5000000,tenure:'leasehold_30',
    pricePerMonth:0,pricePerNight:0,minStayDays:30,
  }});
  assert.deepEqual(result.errors,[]);
  return result.body;
}
async function fixture(count=0) {
  const id='project_'+randomUUID();
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore(), batch=writeBatch(db);
    batch.set(doc(db,'properties',id),{id,ownerId:operatorId,approvalStatus:'approved'});
    for(let i=0;i<count;i++) batch.set(doc(db,'properties',id,'listings','u'+i),{
      ...body(id,'A'+i),id:'u'+i,approvalStatus:'approved',createdAt:new Date(2025,0,1),updatedAt:new Date(2025,0,1),
    });
    await batch.commit();
  });
  return id;
}

for(const count of [51,201,401]) test('OSS-21 exact IDs and final unit for all three roles, n='+count,async()=>{
  const pid=await fixture(count);
  const expected=Array.from({length:count},(_,i)=>'u'+i).sort();
  for(const rows of await Promise.all([guest.fetchApprovedListings(pid),owner.fetchMyListings(pid,ownerId),operator.fetchAllListings(pid)])){
    assert.deepEqual(rows.map(r=>r.id),expected);
    assert.equal(rows.at(-1).unitCode,'A'+expected.at(-1).slice(1));
    assert.ok(rows.some(r=>r.id==='u'+(count-1)));
  }
});

test('OSS-22 legacy rows use immutable ID, last-row race rejects stale editor and reload preserves winner',async()=>{
  const pid=await fixture(401);
  for(const id of ['u0','u400','u99']){
    const snapshot=await owner.fetchMyListings(pid,ownerId);
    const original=snapshot.find(row=>row.id===id);
    if(id==='u99') assert.equal(snapshot.at(-1).id,id);
    const revised=body(pid,original.unitCode,42);
    if(id==='u99'){
      const copy=(await second.fetchMyListings(pid,ownerId)).at(-1);
      const attempts=await Promise.allSettled([
        owner.saveUnitListing(revised,original),
        second.saveUnitListing({...revised,areaSqm:43},copy)
      ]);
      assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1);
      const loser=attempts.findIndex(a=>a.status==='rejected');
      const session=loser===0?owner:second;
      assert.ok(attempts[loser].reason instanceof session.ListingVersionConflict);
      const fresh=(await session.fetchMyListings(pid,ownerId)).at(-1);
      assert.equal(fresh.areaSqm,loser===0?43:42);
      await session.saveUnitListing(revised,fresh);
    } else await owner.saveUnitListing(revised,original);
    const pending=(await operator.fetchAllListings(pid)).find(r=>r.id===id);
    assert.equal(pending.areaSqm,42);
    assert.equal(pending.approvalStatus,'pending');
    assert.ok(original.createdAt.isEqual(pending.createdAt));
    await operator.moderateListing(pid,id,'approved',pending);
    await assert.rejects(owner.saveUnitListing(revised),owner.ListingVersionConflict);
  }
  const visible=await guest.fetchApprovedListings(pid);
  assert.equal(visible.length,401);
  assert.deepEqual(visible.filter(r=>r.areaSqm===42).map(r=>r.id),['u0','u400','u99']);
});

test('OSS-09 after a fresh client re-parses the CSV, no second write of the first 350 units',async()=>{
  const pid=await fixture();
  const csv=Array.from({length:351},(_,i)=>'U'+i+',available,200000').join('\n');
  const load=async api=>{
    const existing=(await api.fetchPropertyStructure(pid)).units;
    const {rows,errors}=api.prepareImportRows(api.parseDelimited(csv),{code:0,status:1,price:2});
    assert.deepEqual(errors,[]);
    const diff=api.diffUnits(rows,{existing,heldUnitIds:new Set(),allowNew:true,updateDetails:false});
    return {diff,propertyId:pid,ownerId:operatorId,sourceLabel:'test.csv',existing,
      sourceHash:await api.fingerprint([rows,true,false]),skipPriceJumps:true,
      confirmedUnitIds:diff.changes.map(c=>c.unitId).filter(Boolean)};
  };
  const input=await load(operator);
  await assert.rejects(operator.applyUnitImport({...input,onProgress:n=>{assert.equal(n,350);throw Error('disconnect')}}),/disconnect/);
  const reopened=await role(operatorId);
  const reread=await load(reopened);
  assert.equal(reread.existing.length,350);
  assert.equal(reread.diff.counts.unchanged,350);
  await reopened.applyUnitImport(reread);
  const final=(await reopened.fetchPropertyStructure(pid)).units;
  assert.deepEqual(final.map(u=>u.id).sort(),Array.from({length:351},(_,i)=>reopened.bulkUnitId('main','U'+i)).sort());
  const timestamps=new Map(final.map(u=>[u.id,u.updatedAt]));
  assert.ok(reread.existing.every(u=>u.updatedAt.isEqual(timestamps.get(u.id))));
  const log=await getDocsFromServer(collection(reopened.db,'properties',pid,'imports'));
  assert.equal(log.size,2);
  assert.equal(new Set(log.docs.map(d=>d.id.split('_')[1])).size,1);
  assert.deepEqual(log.docs.map(d=>d.get('counts.done')).sort((a,b)=>a-b),[350,351]);
  assert.equal(log.docs.reduce((s,d)=>s+d.get('counts.new'),0),351);
});
