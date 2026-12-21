import type { CustomerEnquiry, EnquiryMessage } from '../types';
import { manualConversation } from './guestThread';

// Compare the reviewed exchange even on legacy rows without server timestamps.
// The message window can stay at 30 while its contents change.
export function assertReviewed(current: CustomerEnquiry, reviewed: CustomerEnquiry) {
  const version = (r: CustomerEnquiry) => JSON.stringify([
    r.id, r.status, r.message, r.adminReply, r.messages, 'updatedAt' in r ? r.updatedAt : undefined,
  ]);
  if (version(current) !== version(reviewed)) throw Error('Enquiry changed');
}

export function conversationStatus(current: CustomerEnquiry, reviewed: CustomerEnquiry, status: CustomerEnquiry['status']) {
  assertReviewed(current, reviewed);
  if (!manualConversation(current) ||
      (current.status === 'closed' ? status !== 'new' : status !== 'closed'))
    throw Error('Invalid conversation transition');
  return { status };
}

type Thread = Pick<
  CustomerEnquiry,
  'status' | 'messages' | 'message' | 'adminReply' | 'clientName' | 'createdAtText'
>;

export function crmReplyPatch(
  existing: Thread,
  message: EnquiryMessage,
  nextStatus?: CustomerEnquiry['status'],
) {
  if (existing.status === 'closed') throw new Error('Enquiry closed');
  if (!message.text.trim()) throw new Error('Empty response');
  const history: EnquiryMessage[] = existing.messages?.length
    ? existing.messages
    : [
        {
          senderRole: 'client',
          senderName: existing.clientName || 'Client',
          text: existing.message,
          sentAtText: existing.createdAtText || message.sentAtText,
        },
        ...(existing.adminReply
          ? [
              {
                senderRole: 'admin' as const,
                senderName: 'Concierge',
                text: existing.adminReply,
                sentAtText: existing.createdAtText || message.sentAtText,
              },
            ]
          : []),
      ];
  // A follow-up on an answered case must return to the "new" inbox.
  // Retain an existing appointment and honour explicit closure.
  const client = message.senderRole === 'client';
  const status =
    existing.status === 'scheduled' && nextStatus !== 'closed' ? 'scheduled' :
    nextStatus ?? (client ? (existing.status === 'replied' ? 'new' : existing.status) : 'replied');
  return {
    messages: [...history, message].slice(-30), // existing Firestore document limit
    status,
    ...(!client ? { adminReply: message.text } : {}),
  };
}
