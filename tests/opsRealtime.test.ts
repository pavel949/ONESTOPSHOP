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
  const queues=['bookings','invoices','enquiries'] as const;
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
    await insert(0,121);
    const record=(key:string)=>(rows:{id:string}[])=>seen.set(key,new Set(rows.map(r=>r.id).filter(id=>id.startsWith('ops_'))));
    unsubscribe=subscribeUserOps(uid,true,{bookings:record('bookings'),invoices:record('invoices'),enquiries:record('enquiries')},db);
    await waitFor(121);
    await insert(121,1);
    await waitFor(122);
    unsubscribe();
    await insert(122,1);
    await new Promise(r=>setTimeout(r,500));
    for(const k of queues)assert.equal(seen.get(k)?.size,122);
  }finally{ unsubscribe?.(); await env.cleanup(); }
});
