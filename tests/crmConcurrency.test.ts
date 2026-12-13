import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, it } from 'node:test';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { commitCrmReply } from '../src/services/crmThread';
import type { EnquiryMessage } from '../src/types';

let env: RulesTestEnvironment;
const owner = 'buyer_test';
const partner = 'partner_test';
const reference = (uid: string, id: string) =>
  doc(
    env
      .authenticatedContext(uid, {
        email: uid + '@example.test',
        email_verified: true,
      })
      .firestore(),
    'enquiries',
    id,
  );
const message = (text: string, senderRole: EnquiryMessage['senderRole'] = 'client'): EnquiryMessage => ({
  text,
  senderRole,
  senderName: 'Test',
  sentAtText: '2026-01-01',
});

before(async () => {
  const address = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(address ?? '', /^(127\.0\.0\.1|localhost):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: Number(address!.split(':').pop()),
    },
  });
});
after(async () => env?.cleanup());

async function create() {
  const id = 'enq_' + crypto.randomUUID();
  const ref = reference(owner, id);
  await setDoc(ref, {
    id,
    userId: owner,
    targetOwnerId: partner,
    destinationId: 'phuket',
    enquiryType: 'service_enquiry',
    subjectTitle: 'Synthetic case',
    clientName: 'Test',
    clientEmail: 'user@example.test',
    clientPhone: '',
    message: 'Quote request',
    recipientEmail: 'test@example.test',
    recipientWhatsApp: '000',
    status: 'new',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref;
}

it('parallel CRM replies preserve all messages and the last client follow-up reopens the inbox', async () => {
  const ref = await create();
  await commitCrmReply(reference(partner, ref.id), message('Quote', 'partner'), 'replied');
  assert.equal((await getDoc(ref)).get('status'), 'replied');
  await Promise.all(
    ['First', 'Second', 'Third'].map((text) => commitCrmReply(reference(owner, ref.id), message(text))),
  );
  const result = await getDoc(ref);
  const texts = result.get('messages').map((m: EnquiryMessage) => m.text);
  assert.deepEqual(texts.slice(0, 2), ['Quote request', 'Quote']);
  assert.deepEqual(texts.slice(2).sort(), ['First', 'Second', 'Third']);
  assert.equal(result.get('status'), 'new');
  assert.equal(result.get('adminReply'), 'Quote');
});

it('unrelated users cannot reply and a closed case never silently reopens', async () => {
  const ref = await create();
  await assert.rejects(commitCrmReply(reference('unrelated', ref.id), message('wrong')));
  await commitCrmReply(ref, message('Done'), 'closed');
  await assert.rejects(commitCrmReply(reference(partner, ref.id), message('Late', 'partner')), /closed/);
  assert.equal((await getDoc(ref)).get('status'), 'closed');
  assert.equal((await getDoc(ref)).get('messages').length, 2);
});

it('scheduled slots retain status in CRM and cannot be released by editing the thread', async () => {
  const sample = (await getDoc(await create())).data()!;
  const id = 'slot_' + crypto.randomUUID();
  const table = 'table_' + crypto.randomUUID();
  await env.withSecurityRulesDisabled(async ctx => {
    const store = ctx.firestore();
    await setDoc(doc(store,'enquiries',id),{...sample,id,status:'scheduled'});
    await setDoc(doc(store,'enquiries',table),{...sample,id:table,subjectTitle:'Table request · QA',serviceId:table});
    await setDoc(doc(store,'slotConfigs','catalogOfferings_'+table),{resources:[{id:'A'}]});
  });
  await commitCrmReply(reference(partner,id),message('Confirmed details','partner'));
  assert.equal((await getDoc(reference(owner,id))).get('status'),'scheduled');
  await assert.rejects(commitCrmReply(reference(partner,id),message('Close','partner'),'closed'));
  await assert.rejects(commitCrmReply(reference(partner,table),message('Confirm','partner'),'scheduled'), {code:'permission-denied'});
  await commitCrmReply(reference(partner,table),message('Please select a slot','partner'),'replied');
});
