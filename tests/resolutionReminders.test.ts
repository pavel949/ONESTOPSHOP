import test from 'node:test';
import assert from 'node:assert/strict';
import type {Firestore} from 'firebase-admin/firestore';
import {deliverResolutionReminders} from '../server/resolutionReminders';
function fixture(overrides={},active=true){
  const current:any={id:'case',assigned:'staff',members:['guest'],stage:'review',reminderDue:100,nextUpdateAt:100,title:'sensitive',...overrides};
  const notes=new Map<string,unknown>();
  const query={where:()=>query,limit:()=>query,get:async()=>({docs:[{id:'case',ref:'case'}]})};
  const db={collection:()=>query,doc:(s:string)=>s,runTransaction:(run:any)=>run({
    get:async (s:string)=>s==='case'?{data:()=>current}:s==='admins/staff'?{exists:true,get:()=>active}:{exists:notes.has(s)},
    create:(s:string,n:unknown)=>notes.set(s,n),update:()=>delete current.reminderDue,
  })} as unknown as Firestore;
  return {db,current,notes};
}
test('due reminder reaches only assigned staff once and contains no case text',async()=>{
  const {db,current,notes}=fixture();
  assert.equal((await deliverResolutionReminders(db,99)).delivered,0);
  assert.equal((await deliverResolutionReminders(db,100)).delivered,1);
  current.reminderDue=100;
  assert.equal((await deliverResolutionReminders(db,101)).delivered,0);
  assert.equal(notes.size,1);
  assert.match([...notes.keys()][0],/^users\/staff\/notifications\/resolution_due_/);
  assert.doesNotMatch(JSON.stringify([...notes.values()]),/sensitive|guest/);
  assert.equal(current.nextUpdateAt,100);
});
test('transaction rechecks status, membership, reassignment, timing and permissions',async()=>{
  for(const {db,notes} of [fixture({stage:'done'}),fixture({stage:'closed'}),fixture({assigned:'guest'}),fixture({assigned:'other'}),fixture({nextUpdateAt:150}),fixture({},false)]){
    assert.deepEqual(await deliverResolutionReminders(db,100),{delivered:0,failed:0});
    assert.equal(notes.size,0);
  }
});
