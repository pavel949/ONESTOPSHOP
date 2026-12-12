import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { auth, db } from '../firebase';

type Source = 'serviceProviders' | 'catalogOfferings';
type Recipient = 'both' | 'supplier' | 'platform';
function recipient(data: Record<string, unknown> | undefined): Recipient | null {
  if (!data) return 'both';
  const value = data.recipient;
  return value === 'supplier' || value === 'platform' || value === 'both' ? value : null;
}

export function usePaymentPolicy(source: Source): Recipient | null {
  const [state, setState] = useState<{ source: Source; value: Recipient | null }>();
  useEffect(() => onSnapshot(doc(db, 'paymentPolicies', source), { includeMetadataChanges: true },
    snap => setState({source, value: snap.metadata.fromCache || snap.metadata.hasPendingWrites ? null : recipient(snap.data())}),
    () => setState(undefined)), [source]);
  return state?.source === source ? state.value : null;
}

export async function updatePaymentPolicy(store: Firestore, source: Source, next: Recipient, previous: Recipient) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw Error('Authentication required');
  const ref = doc(store, 'paymentPolicies', source);
  const log = doc(collection(ref, 'changes'));
  await runTransaction(store, async tx => {
    if (recipient((await tx.get(ref)).data()) !== previous) throw Error('Policy changed');
    tx.set(ref, { recipient: next, revision: log.id, updatedAt: serverTimestamp() });
    tx.set(log, { previous, recipient: next, by: uid, updatedAt: serverTimestamp() });
  });
}
