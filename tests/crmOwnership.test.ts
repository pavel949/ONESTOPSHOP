import test from 'node:test';
import assert from 'node:assert/strict';
import {intake} from '../server/resortInbox';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

// Only build local document references. All transaction reads and writes are simulated.
test('intake assigns server-resolved owner, never trusts guest target and does not overwrite existing cases',async()=>{
  const app=initializeApp({projectId:'demo-ownership'},'ownership-test');
  try{
    const db=getFirestore(app);
    for(const [owner,active,existing,expected] of [
      ['admin',true,false,'admin'],['admin',false,false,''],['guest',true,false,''],
      ['',true,false,''],['admin',true,true,'']
    ] as const){
      const writes=new Map<string,any>();
      const tx={
        getAll:async()=>[{exists:false},{exists:true},{exists:existing},{data:()=>undefined}],
        get:async(ref:any)=>{assert.equal(ref.path,'admins/admin');return {get:()=>active}},
        create:(ref:any,data:any)=>writes.set(ref.path,data),
      };
      await intake(db,tx as any,'enq_test',{userId:'guest',targetOwnerId:'impostor',destinationId:'phuket'},owner);
      const key='crmOpportunities/enq_test';
      if(existing){assert.ok(!writes.has(key));continue}
      assert.equal(writes.get(key).assigned,expected);
      assert.equal(writes.get(key+'/history/intake').assigned,expected);
      assert.equal([...writes.keys()].some(k=>k.startsWith('users/')),!!expected);
    }
  }finally{await deleteApp(app)}
});
