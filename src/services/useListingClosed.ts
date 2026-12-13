import { useEffect, useState } from 'react';
import { collection, documentId, endAt, onSnapshot, orderBy, query, startAt } from 'firebase/firestore';
import { db } from '../firebase';
import { inventoryResourceId } from './inventory';

/** Availability hint. The order transaction and Firestore rules enforce the final decision. */
export function useListingClosed(id: string | undefined, date: string, days = 1) {
  const [closed, setClosed] = useState('');
  const key = id + '/' + date + '/' + days;
  useEffect(() => {
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        !Number.isInteger(days) || days < 1 || days > 480) return;
    const prefix = inventoryResourceId(id) + '__';
    const last = new Date(Date.parse(date) + (days - 1)*86400000).toISOString().slice(0,10);
    return onSnapshot(query(collection(db,'inventoryLocks'),orderBy(documentId()),
      startAt(prefix + date),endAt(prefix + last)), { includeMetadataChanges:true }, snap => {
      if (!snap.metadata.fromCache) setClosed(snap.empty ? '' : key);
    }, () => setClosed(''));
  }, [id,date,days,key]);
  return key === closed;
}
