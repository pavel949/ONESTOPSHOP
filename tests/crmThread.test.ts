import assert from 'node:assert/strict';
import { it } from 'node:test';
import { crmReplyPatch } from '../src/services/crmThread';

const legacy = { status: 'replied' as const, message: 'Quote', adminReply: 'Offer', clientName: 'Fixture' };
const reply = {
  senderRole: 'client' as const,
  senderName: 'Fixture',
  text: 'When?',
  sentAtText: '2026-01-01',
};
it('legacy enquiries go back to the new inbox and keep the original exchange', () => {
  const result = crmReplyPatch(legacy, reply);
  assert.deepEqual(
    result.messages.map((m) => m.text),
    ['Quote', 'Offer', 'When?'],
  );
  assert.equal(result.status, 'new');
  assert.ok(!Object.hasOwn(result, 'adminReply'));
});
it('a follow-up preserves an appointment; closing is explicit and final', () => {
  assert.equal(crmReplyPatch({ ...legacy, status: 'scheduled' }, reply).status, 'scheduled');
  assert.equal(crmReplyPatch(legacy, reply, 'closed').status, 'closed');
  assert.throws(() => crmReplyPatch({ ...legacy, status: 'closed' }, reply));
  assert.throws(() => crmReplyPatch(legacy, { ...reply, text: '  ' }));
});
it('a partner response includes its attachments and respects the Firestore window', () => {
  const result = crmReplyPatch(
    { ...legacy, messages: Array(30).fill(reply) },
    {
      ...reply,
      senderRole: 'partner',
      text: 'Today',
      attachments: [{ name: 'quote', url: 'https://example.test/quote' }],
    },
  );
  assert.equal(result.status, 'replied');
  assert.equal(result.adminReply, 'Today');
  assert.equal(result.messages.length, 30);
  assert.equal(result.messages.at(-1)?.attachments?.[0].name, 'quote');
});

import type { CustomerEnquiry } from '../src/types';
import {assertReviewed, conversationStatus} from '../src/domain/crmThread';

it('closing and reopening a reviewed chat only change status and never repeat a reply',()=>{
  const row={...legacy,id:'enq_1',subjectTitle:'Request'} as CustomerEnquiry;
  assert.deepEqual(conversationStatus(row,row,'closed'),{status:'closed'});
  const closed={...row,status:'closed' as const};
  assert.deepEqual(conversationStatus(closed,closed,'new'),{status:'new'});
  assert.throws(()=>conversationStatus(closed,closed,'closed'));
  assert.throws(()=>conversationStatus(row,row,'new'));
  const scheduled={...row,status:'scheduled' as const};
  assert.equal(crmReplyPatch(scheduled,{...reply,senderRole:'admin'},'replied').status,'scheduled');
  const table={...scheduled,subjectTitle:'Table request · Cafe',message:'Table request · 19:00'};
  const resort={...row,id:'enq_'+'b'.repeat(40),enquiryType:'booking_inquiry' as const,propertyId:'layantara-villa-resort'};
  for (const managed of [table, resort, {...scheduled,id:'slot_1'}]) {
    assert.throws(()=>conversationStatus(managed,managed,'closed'));
    const closedManaged={...managed,status:'closed' as const};
    assert.throws(()=>conversationStatus(closedManaged,closedManaged,'new'));
  }
});
it('a new message or status invalidates a pending operator confirmation even with a full message window',()=>{
  const row={...legacy,id:'enq_1',subjectTitle:'Request',messages:Array(30).fill(reply)} as CustomerEnquiry;
  const changed={...row,messages:[...row.messages!.slice(1),{...reply,text:'Another date'}]};
  assert.throws(()=>assertReviewed(changed,row));
  assert.throws(()=>conversationStatus(changed,row,'closed'));
  assert.throws(()=>assertReviewed({...row,status:'new'},row));
  assert.doesNotThrow(()=>assertReviewed({...row},row));
});
