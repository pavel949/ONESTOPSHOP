import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {expireCarts} from '../server/cartRetention';
import {CART_RETENTION_MS} from '../src/domain/cartRetention';

test('expiry paginates, keeps active carts, other collections and orders, and is idempotent',async()=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:'demo-crm106'},crypto.randomUUID());
  try{
    const db=getFirestore(app), batch=db.batch();
    const now=Date.now(), old=Timestamp.fromMillis(now-CART_RETENTION_MS);
    for(let i=0;i<105;i++)batch.set(db.doc('users/stale'+i+'/cart/current'),{updatedAt:old,lines:[{address:'fixture'}]});
    const kept=['orders/old','bookings/example/cart/current','users/active/cart/current'];
    for(const path of kept)batch.set(db.doc(path),{updatedAt:path.includes('active')?Timestamp.fromMillis(old.toMillis()+1):old});
    await batch.commit();
    assert.deepEqual(await expireCarts(db,now),{removed:105,changed:0});
    assert.deepEqual(await expireCarts(db,now),{removed:0,changed:0});
    for(const path of kept)assert.ok((await db.doc(path).get()).exists);
  }finally{await deleteApp(app)}
});

import {runCampaignQueue} from '../server/campaignQueue';
test('queued offers survive tab closure, recheck consent and role, and suppress duplicates',async()=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:'demo-crm106'},crypto.randomUUID());
  try{
    const db=getFirestore(app), now=Timestamp.now(), editor='agent42',campaign='b'.repeat(20);
    const recipients=['yes','no','renewed','abroad'].map(uid=>({uid,caseId:'case_'+uid,consent:now}));
    const job={created:now,editor,campaign,rev:1,count:4,state:'pending',recipients};
    await db.doc('admins/'+editor).set({active:true});
    await db.doc('crmCampaigns/'+campaign).set({rev:1,state:'active',title:'Test',body:'Demo',path:'/',destinationId:'phuket'});
    for(const {uid,caseId} of recipients){
      await db.doc('crmSubscriptions/'+uid).set({enabled:uid!=='no',updated:uid==='renewed'?Timestamp.fromMillis(now.toMillis()+1):now});
      await db.doc('enquiries/'+caseId).set({userId:uid,destinationId:uid==='abroad'?'foreign':'phuket'});
    }
    const jobs=db.collection('crmInboxJobs');
    await jobs.doc('a1').set(job);
    await Promise.all([runCampaignQueue(db),runCampaignQueue(db)]);
    const report=await jobs.doc('a1').get();
    assert.equal(report.get('delivered'),1);
    assert.equal(report.get('skipped'),3);
    assert.equal(report.get('recipients'),undefined);
    await jobs.doc('a2').set(job);
    await runCampaignQueue(db);
    assert.equal((await jobs.doc('a2').get()).get('existing'),1);
    await db.doc('admins/'+editor).update({active:false});
    await jobs.doc('a3').set(job);
    await runCampaignQueue(db);
    assert.equal((await jobs.doc('a3').get()).get('state'),'cancelled');
    for(const {uid} of recipients)assert.equal((await db.doc('crmSubscriptions/'+uid+'/offers/'+campaign).get()).exists,uid==='yes');
  }finally{await deleteApp(app)}
});

import {createHash} from 'node:crypto';
import {linkContact} from '../server/crmContactLink';
import {getAuth} from 'firebase-admin/auth';
test('explicit verified contact decision moves links exactly once and keeps audit history',async()=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST??'',/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:'demo-crm106'},crypto.randomUUID());
  try{
    const db=getFirestore(app),auth=getAuth(app),source='m_'+'z'.repeat(20);
    const old=db.doc('crmClients/'+source);
    await old.set({uid:'',rev:1,email:'link@example.test',kind:'person',name:'Test',phone:'',contact:'',roles:['Гость'],tags:'new',preferences:'',company:''});
    await db.doc('admins/linker').set({active:true});
    const {uid}=await auth.createUser({email:'link@example.test',emailVerified:false});
    const account=db.doc('crmClients/u_'+uid);
    const deal=db.doc('crmOpportunities/manual_'+'x'.repeat(20));
    await deal.set({rev:1,contactId:source,userId:'',amount:44000});
    await account.set({...(await old.get()).data(),uid,rev:1,phone:'+66 80 000 0001'});
    const lock=db.doc('crmContactKeys/'+createHash('sha256').update('1:66800000001').digest('hex'));
    const request={source,uid,sourceRev:1,targetRev:1};
    await assert.rejects(linkContact(db,'guest',request,auth),/forbidden/);
    await assert.rejects(linkContact(db,'linker',request,auth),/unverified/);
    await auth.updateUser(uid,{emailVerified:true});
    await assert.rejects(linkContact(db,'linker',{...request,sourceRev:2},auth),/conflict/);
    assert.equal((await deal.get()).get('contactId'),source);
    await lock.set({contact:'unrelated'});
    await assert.rejects(linkContact(db,'linker',request,auth),/conflict/);
    assert.equal((await lock.get()).get('contact'),'unrelated');
    assert.equal((await old.get()).exists,true);
    await lock.delete();
    assert.deepEqual(await Promise.all([linkContact(db,'linker',request,auth),linkContact(db,'linker',request,auth)]),[1,1]);
    assert.equal((await lock.get()).get('contact'),'u_'+uid);
    assert.equal((await old.get()).exists,false);
    assert.equal((await account.get()).get('tags'),'new');
    assert.equal((await deal.get()).get('contactId'),'u_'+uid);
    assert.equal((await deal.get()).get('amount'),44000);
    assert.equal((await deal.collection('history').get()).size,1);
    assert.equal((await db.doc('crmContactLinks/'+source).get()).get('editor'),'linker');
    assert.equal((await db.doc('crmSubscriptions/'+uid).get()).exists,false);
  }finally{await deleteApp(app)}
});
