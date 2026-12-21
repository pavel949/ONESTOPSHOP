import type { DocumentReference } from 'firebase/firestore';
import { firestore } from '../firebaseLazy';
import type { CustomerEnquiry, EnquiryMessage } from '../types';
import { assertReviewed, crmReplyPatch } from '../domain/crmThread';
import { resortThread } from '../domain/guestThread';
export { crmReplyPatch } from '../domain/crmThread';

export async function commitCrmReply(
  ref: DocumentReference,
  message: EnquiryMessage,
  nextStatus?: CustomerEnquiry['status'],
  reviewed?: CustomerEnquiry,
) {
  const { runTransaction, serverTimestamp } = await firestore();
  // Rebuild the thread on every retry so concurrent writes cannot replace each other.
  await runTransaction(ref.firestore, async (tx) => {
    const snapshot = await tx.get(ref);
    if (!snapshot.exists()) throw new Error('Enquiry unavailable');
    const current = snapshot.data() as CustomerEnquiry;
    if (reviewed) assertReviewed(current, reviewed);
    if (nextStatus === 'closed' && resortThread(current)) throw Error('Use the booking workflow');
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
      ...crmReplyPatch(current, message, status),
      updatedAt: serverTimestamp(),
    });
  });
}
