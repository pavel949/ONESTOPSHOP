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
