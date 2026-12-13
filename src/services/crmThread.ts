import { runTransaction, serverTimestamp, type DocumentReference } from 'firebase/firestore';
import type { CustomerEnquiry, EnquiryMessage } from '../types';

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
    nextStatus ?? (client ? (existing.status === 'replied' ? 'new' : existing.status) : 'replied');
  return {
    messages: [...history, message].slice(-30), // existing Firestore document limit
    status,
    ...(!client ? { adminReply: message.text } : {}),
  };
}

export async function commitCrmReply(
  ref: DocumentReference,
  message: EnquiryMessage,
  nextStatus?: CustomerEnquiry['status'],
) {
  // Rebuild the thread on every retry so concurrent writes cannot replace each other.
  await runTransaction(ref.firestore, async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw new Error('Enquiry unavailable');
    let status=nextStatus;
    // A message cannot release a server-managed reservation.
    if (snapshot.id.startsWith('slot_') && snapshot.get('status') === 'scheduled') {
      if (nextStatus === 'closed') throw new Error('Cancel in the booking calendar');
      status = 'scheduled';
    }
    if(snapshot.get('subjectTitle')?.startsWith('Table request · ')&&snapshot.get('status')==='scheduled'){
      if(nextStatus==='scheduled')throw new Error('Already confirmed');
      if(nextStatus!=='closed')status='scheduled';
    }
    tx.update(ref, {
      ...crmReplyPatch(snapshot.data() as Thread, message, status),
      updatedAt: serverTimestamp(),
    });
  });
}
