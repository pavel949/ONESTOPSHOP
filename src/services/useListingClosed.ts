import { useEffect, useState } from 'react';
import { rangeAvailability, watchInventory } from './inventoryAvailability';
import { inventoryResourceId } from './inventory';

/** Availability hint. The order transaction and Firestore rules enforce the final decision. */
export function useListingClosed(id: string | undefined, date: string, days = 1) {
  const [closed, setClosed] = useState('');
  const key = id + '/' + date + '/' + days;
  useEffect(() => {
    if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        !Number.isInteger(days) || days < 1 || days > 480) return;
    const resource = inventoryResourceId(id);
    const last = new Date(Date.parse(date) + (days - 1)*86400000).toISOString().slice(0,10);
    return watchInventory(
      signal => rangeAvailability(resource, date, last, signal),
      rows => setClosed(rows === null || rows.length ? key : ''),
    );
  }, [id,date,days,key]);
  return key === closed;
}
