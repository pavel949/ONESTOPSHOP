import assert from 'node:assert/strict';
import test from 'node:test';
import {intake,alertOwner} from '../server/resortInbox';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';

test('contact information and free text remain in private CRM, never in notification previews or retry documents',async()=>{
  const app=initializeApp({projectId:'demo-private-notices'},'private-notices');
  try{
    const db=getFirestore(app);
    const notices:any[]=[],crm:any[]=[];
    const tx={
      getAll:async()=>[{exists:false},{exists:false},{exists:false},{data:()=>undefined}],
      get:async()=>({get:()=>true}),
      create:(ref:any,value:any)=>(ref.path.startsWith('crm')?crm:notices).push(value),
    };
    await intake(db,tx as any,'enq_example',{
      userId:'guest',clientName:'Sensitive Name',clientPhone:'+66000000000',
      clientEmail:'sensitive@example.test',subjectTitle:'Sensitive subject',
      message:'Sensitive message',destinationId:'phuket'
    },'staff');
    alertOwner(db,tx as any,'enq_example','staff','step2');
    assert.equal(notices.filter(row=>row.referenceId==='enq_example').length,2);
    assert.equal(notices.filter(row=>row.state==='pending').length,2);
    assert.doesNotMatch(JSON.stringify(notices),/sensitive|66000000000/i);
    assert.match(JSON.stringify(crm),/sensitive@example.test/);
    assert.match(JSON.stringify(crm),/Sensitive message/);
  }finally{await deleteApp(app)}
});
