import test from 'node:test';
import assert from 'node:assert/strict';
import {intake,canRecoverAssignment} from '../server/resortInbox';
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

test('owner recovery only claims untouched open cases matching the original guest and destination',()=>{
  const source={status:'new',userId:'guest1',destinationId:'phuket'};
  const deal={...source,assigned:'',rev:1,event:'intake',editor:'onestopshop',stage:'a'};
  assert.equal(canRecoverAssignment(deal,source,'manager'),true);
  for(const invalid of [
    {userId:'another'}, {destinationId:'bali'}, {assigned:'staff'}, {stage:'lost'},
    {stage:'won'}, {stage:'invalid'}, {rev:2}, {event:'manual'}, {editor:'employee'}
  ])assert.equal(canRecoverAssignment({...deal,...invalid},source,'manager'),false);
  for(const status of ['scheduled','replied','closed','']){
    assert.equal(canRecoverAssignment(deal,{...source,status},'manager'),false);
  }
  assert.equal(canRecoverAssignment(deal,undefined,'manager'),false);
  assert.equal(canRecoverAssignment(undefined,source,'manager'),false);
  assert.equal(canRecoverAssignment(deal,source,'guest1'),false);
  assert.equal(canRecoverAssignment(deal,source,''),false);
});
