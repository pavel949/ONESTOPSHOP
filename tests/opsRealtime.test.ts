import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import {doc,writeBatch,type Firestore} from 'firebase/firestore';
import {subscribeUserOps} from '../src/services/realtime';

test('OSS-06: open operator queues receive new orders beyond historical page limits',async()=>{
  const address=process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(address,/^(localhost|127\.0\.0\.1):\d+$/);
  const env=await initializeTestEnvironment({projectId:'demo-onestop',firestore:{
    host:'127.0.0.1',port:Number(address.split(':')[1]),rules:readFileSync('firestore.rules','utf8'),
  }});
  const seen = new Map<string,Set<string>>();
  const queues=['bookings','invoices','enquiries','serviceTickets','emergencyRequests'] as const;
  const uid='queue_admin';
  const db=env.authenticatedContext(uid,{email_verified:true,email:'admin@example.test'}).firestore() as unknown as Firestore;
  async function insert(first:number,count:number){
    await env.withSecurityRulesDisabled(async ctx=>{
      const store=ctx.firestore();
      const batch=writeBatch(store);
      if(!first)batch.set(doc(store,'admins',uid),{active:true});
      for(const key of queues) for(let i=first;i<first+count;i++){
        const id='ops_'+i;
        batch.set(doc(store,key,id),{id,userId:'synthetic',status:'pending'});
      }
      await batch.commit();
    });
  }
  async function waitFor(n:number){
    const deadline=Date.now()+20000;
    while(Date.now()<deadline){
      if(queues.every(key=>seen.get(key)?.size===n && seen.get(key)?.has('ops_'+(n-1)))) return;
      await new Promise(r=>setTimeout(r,100));
    }
    assert.fail('Queues out of sync: '+queues.map(k=>k+':'+seen.get(k)?.size));
  }
  let unsubscribe:undefined|(()=>void);
  try {
    await insert(0,80);
    await insert(80,41);
    let initialQueues:string[]|undefined;
    const record=(key:string)=>(rows:{id:string}[])=>seen.set(key,new Set(rows.map(r=>r.id).filter(id=>id.startsWith('ops_'))));
    unsubscribe=subscribeUserOps(uid,true,{bookings:record('bookings'),invoices:record('invoices'),enquiries:record('enquiries'),
      serviceTickets:record('serviceTickets'),emergencyRequests:record('emergencyRequests'),
      opsSynced:ready=>{if(ready&&!initialQueues) initialQueues=[...seen.keys()]},
    },db);
    await waitFor(121);
    for(const key of queues.filter(k=>k!=='enquiries')) assert.ok(initialQueues?.includes(key),key+' missing at first ready');
    await insert(121,1);
    await waitFor(122);
    unsubscribe();
    await insert(122,1);
    await new Promise(r=>setTimeout(r,500));
    for(const k of queues)assert.equal(seen.get(k)?.size,122);
  }finally{ unsubscribe?.(); await env.cleanup(); }
});

test('OSS-06 supplier sees missed messages once after reconnect, without leaking unrelated leads', async () => {
  const {disableNetwork,enableNetwork} = await import('firebase/firestore');
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(host,/^(localhost|127\.0\.0\.1):\d+$/);
  const env = await initializeTestEnvironment({projectId:'demo-onestop',firestore:{
    host:'127.0.0.1',port:Number(host.split(':')[1]),rules:readFileSync('firestore.rules','utf8')
  }});
  const uid = 'supplier_' + crypto.randomUUID();
  const db = env.authenticatedContext(uid,{email_verified:true,email:'demo@example.test'}).firestore() as unknown as Firestore;
  let ready=false;
  let ids:string[]=[];
  const wait=async(check:()=>boolean)=>{
    const until=Date.now()+10000;
    while(!check() && Date.now()<until) await new Promise(r=>setTimeout(r,50));
    assert.ok(check());
  };
  const stop=subscribeUserOps(uid,false,{
    enquiries:rows=>{ ids=rows.map(row=>row.id); },
    enquiriesSynced:value=>{ ready=value; }
  },db);
  try {
    await wait(()=>ready);
    await disableNetwork(db);
    await wait(()=>!ready);
    await env.withSecurityRulesDisabled(async ctx=>{
      const store=ctx.firestore();
      const batch=writeBatch(store);
      for(const [suffix,userId,targetOwnerId] of [['one','buyer',uid],['both',uid,uid],['other','buyer','other']]){
        batch.set(doc(store,'enquiries',uid+suffix),{userId,targetOwnerId,status:'new'});
      }
      await batch.commit();
    });
    // Stay disconnected beyond the first listener restart.
    await new Promise(resolve => setTimeout(resolve, 4500));
    assert.equal(ready,false);
    await enableNetwork(db);
    await wait(()=>ready && ids.length===2);
    assert.deepEqual(ids.sort(),[uid+'both',uid+'one']);
  } finally { stop(); await env.cleanup(); }
});
