import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {intake,drainInbox} from '../server/resortInbox';
import {resortStep} from '../server/resortFlow';

test('manager retry only resends failed channels, concurrent retries converge and guests see no delivery status',async t=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '',/^127\.0\.0\.1:\d+$/);
  const app=initializeApp({projectId:'demo-resort-delivery'},'delivery');
  const db=getFirestore(app);
  const id='enq_'+'a'.repeat(40);
  const row={userId:'guest',destinationId:'phuket',clientName:'Demo'};
  await db.doc('enquiries/'+id).create(row);
  await db.doc('layantaraQuotes/'+id).create({units:'V1',state:'requested'});
  await db.runTransaction(tx=>intake(db,tx,id,row,'staff'));
  const env=process.env;
  process.env={...env,BREVO_API_KEY:'fixture',RESORT_MAIL_FROM:'sender@example.test',RESORT_TELEGRAM_TOKEN:'fixture',RESORT_TELEGRAM_CHAT:'fixture'};
  t.after(async()=>{process.env=env;await deleteApp(app)});
  let email=0,chat=0;
  t.mock.method(globalThis,'fetch',async (url:string)=>{
    if(url.includes('brevo'))return new Response('{}',{status:++email===1?503:201});
    chat++;return new Response('{"ok":true}');
  });
  await drainInbox(db,id);
  const view=()=>resortStep(db,'staff',true,{id,step:'view'}) as Promise<any>;
  assert.deepEqual((await view()).deliveryIssues,['Email · http_503']);
  assert(!('deliveryIssues' in await resortStep(db,'guest',false,{id,step:'view'})));
  const retry={id,step:'retryDelivery',revision:0};
  await assert.rejects(resortStep(db,'guest',false,retry));
  const task=(await db.collection('resortOutbox').get()).docs[0].ref;
  await task.update({lastAttempt:Date.now()-31000});
  await Promise.all([1,2].map(()=>resortStep(db,'staff',true,retry)));
  assert.equal(email,2);assert.equal(chat,1);
  assert.equal((await task.get()).get('body'),undefined);
  assert.deepEqual((await view()).deliveryIssues,[]);
  assert.equal((await db.collection('crmOpportunities').get()).size,1);
});
