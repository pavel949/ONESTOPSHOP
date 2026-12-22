import { runTransaction, serverTimestamp, type DocumentSnapshot, type Firestore, type Timestamp } from 'firebase/firestore';
import type { LayantaraTerms } from '../domain/layantaraTerms';
import type { TransferTerms } from '../domain/transferTerms';

export async function saveCommercialTerms(db: Firestore, reviewed: DocumentSnapshot, terms: LayantaraTerms | TransferTerms) {
  await runTransaction(db, async transaction => {
    const current = await transaction.get(reviewed.ref);
    const reviewedAt = reviewed.get('updatedAt') as Timestamp | undefined;
    const currentAt = current.get('updatedAt') as Timestamp | undefined;
    if (reviewed.exists() !== current.exists() ||
        (reviewedAt ? !currentAt?.isEqual(reviewedAt) : currentAt !== undefined)) {
      throw Error('stale-terms');
    }
    transaction.set(reviewed.ref, { terms, updatedAt: serverTimestamp() });
  });
}
