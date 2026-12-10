import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
  type Query,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';

/**
 * Live subscriptions for everything a signed-in person acts on: their own
 * records and the records addressed to them as owner/partner. Each collection
 * merges the "mine" and "addressed to me" queries so one setter gets one list.
 */

export interface AppNotification {
  id: string;
  titleRu: string;
  titleEn: string;
  bodyRu?: string;
  bodyEn?: string;
  kind?: string;
  link?: string;
  read: boolean;
  createdAt?: string;
}

type Setter<T> = (rows: T[]) => void;

function mergedListener<T extends { id?: string }>(queries: Query[], set: Setter<T>): Unsubscribe {
  const parts: Map<string, T>[] = queries.map(() => new Map());
  const emit = () => {
    const all = new Map<string, T>();
    parts.forEach((p) => p.forEach((v, k) => all.set(k, v)));
    set(Array.from(all.values()));
  };
  const unsubs = queries.map((q, i) =>
    onSnapshot(
      q,
      (snap) => {
        const m = new Map<string, T>();
        snap.docs.forEach((d) => m.set(d.id, { id: d.id, ...(d.data() as T) }));
        parts[i] = m;
        emit();
      },
      // A query the rules refuse (e.g. owner-side for a plain guest) just stays empty.
      () => undefined
    )
  );
  return () => unsubs.forEach((u) => u());
}

export interface OpsSetters {
  bookings?: Setter<any>;
  invoices?: Setter<any>;
  serviceTickets?: Setter<any>;
  enquiries?: Setter<any>;
  emergencyRequests?: Setter<any>;
  notifications?: Setter<AppNotification>;
}

export function subscribeUserOps(uid: string, isAdmin: boolean, set: OpsSetters): Unsubscribe {
  const c = (name: string) => collection(db, name);
  const mine = (name: string, field = 'userId', n = 50) =>
    query(c(name), where(field, '==', uid), limit(n));
  const all = (name: string) => query(c(name), limit(100));

  const unsubs: Unsubscribe[] = [];
  const add = (queries: Query[], setter?: Setter<any>) => {
    if (setter) unsubs.push(mergedListener(queries, setter));
  };

  add(isAdmin ? [all('bookings')] : [mine('bookings'), mine('bookings', 'stayOwnerId')], set.bookings);
  add(isAdmin ? [all('invoices')] : [mine('invoices'), mine('invoices', 'payeeId')], set.invoices);
  add(
    isAdmin ? [all('serviceTickets')] : [mine('serviceTickets'), mine('serviceTickets', 'providerOwnerId')],
    set.serviceTickets
  );
  add(
    isAdmin ? [query(c('enquiries'), limit(120))] : [mine('enquiries'), mine('enquiries', 'targetOwnerId')],
    set.enquiries
  );
  add(isAdmin ? [all('emergencyRequests')] : [mine('emergencyRequests', 'userId', 30)], set.emergencyRequests);

  if (set.notifications) {
    const notes = set.notifications;
    unsubs.push(
      onSnapshot(
        query(collection(db, 'users', uid, 'notifications'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => notes(snap.docs.map((d) => ({ id: d.id, read: false, ...(d.data() as any) }))),
        () => notes([])
      )
    );
  }
  return () => unsubs.forEach((u) => u());
}

export async function markNotificationRead(uid: string, noteId: string): Promise<void> {
  await updateDoc(doc(db, 'users', uid, 'notifications', noteId), { read: true });
}
