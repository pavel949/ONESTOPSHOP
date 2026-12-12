import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import { auth, db } from '../firebase';

export type Source = 'serviceProviders' | 'catalogOfferings' | 'stays' | 'properties' | 'charters' | 'mobility';
export type Recipient = 'both' | 'supplier' | 'platform' | 'inherit';
type Item = {id:string; ownerId:string};
type Mode = Exclude<Recipient,'inherit'>;
type Data = Record<string, unknown>;

export function policyRef(store: Firestore, source: Source, item?: Item) {
  const base = doc(store,'paymentPolicies',source);
  return item ? doc(base,'items',item.id) : base;
}

export function readMode(data?: Data, item?: Item, source:Source = 'serviceProviders'): Recipient | null {
  if (!data || (item && item.ownerId !== data.ownerId)) return item ? 'inherit' : (source === 'serviceProviders' || source === 'catalogOfferings' ? 'both' : 'platform');
  const value = data.recipient;
  if (item && value === 'inherit') return value;
  return value === 'supplier' || value === 'platform' || value === 'both' ? value : null;
}

export function usePaymentPolicy(source: Source) {
  const [activeSource, setActiveSource] = useState(source);
  const [base, setBase] = useState<Recipient | null>(null);
  const [items, setItems] = useState<Map<string,Data> | null>(null);
  useEffect(() => {
    setActiveSource(source);
    setBase(null);
    setItems(null);
    const ref = policyRef(db,source);
    const options = {includeMetadataChanges:true};
    const stopBase = onSnapshot(ref,options,
      snap => setBase(snap.metadata.fromCache || snap.metadata.hasPendingWrites ? null : readMode(snap.data(),undefined,source)),
      () => setBase(null));
    const stopItems = onSnapshot(collection(ref,'items'),options,
      snap => setItems(snap.metadata.fromCache || snap.metadata.hasPendingWrites ? null :
        new Map(snap.docs.map(row => [row.id,row.data()]))),
      () => setItems(null));
    return () => { stopBase(); stopItems(); };
  }, [source]);
  return (item: Item): Mode | null => {
    if (activeSource !== source || !items || !base || base === 'inherit') return null;
    const mode = readMode(items.get(item.id),item);
    return mode === 'inherit' ? base : mode;
  };
}

export async function updatePaymentPolicy(store: Firestore, source: Source, next: Recipient, previous: Recipient, item?: Item) {
  const uid = auth.currentUser?.uid;
  if (!uid) throw Error('Authentication required');
  const ref = policyRef(store,source,item);
  const log = doc(collection(ref, 'changes'));
  await runTransaction(store, async tx => {
    if (readMode((await tx.get(ref)).data(),item,source) !== previous) throw Error('Policy changed');
    const fields = {recipient:next, updatedAt:serverTimestamp(), ...(item ? {ownerId:item.ownerId} : {})};
    tx.set(ref, {...fields, revision:log.id});
    tx.set(log, {...fields, previous, by:uid});
  });
}
