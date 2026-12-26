import type { Firestore, Query, Unsubscribe } from 'firebase/firestore';
import { firebase, live, type FirestoreSdk, type Sdk } from '../firebaseLazy';

// SDK bindings, filled before any listener starts, so this module stays out of the first-paint bundle.
let collection!: FirestoreSdk['collection'];
let doc!: FirestoreSdk['doc'];
let limit!: FirestoreSdk['limit'];
let onSnapshot!: FirestoreSdk['onSnapshot'];
let orderBy!: FirestoreSdk['orderBy'];
let query!: FirestoreSdk['query'];
let updateDoc!: FirestoreSdk['updateDoc'];
let where!: FirestoreSdk['where'];
function bind(s: Sdk) {
  ({ collection, doc, limit, onSnapshot, orderBy, query, updateDoc, where } = s.fs);
}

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
  /** The record this is about, and for owner alerts the console section that shows it. */
  referenceId?: string;
  desk?: string;
  destinationId?: string;
  read: boolean;
  createdAt?: string;
}

type Setter<T> = (rows: T[]) => void;

// A cache snapshot is not proof that the supplier queue is complete.
function mergedListener<T extends { id?: string }>(
  queries: Query[], set: Setter<T>, sync?: (ready: boolean) => void
): Unsubscribe {
  const parts = queries.map(() => new Map<string, T>());
  const ready = queries.map(() => false);
  const emit = () => {
    const all = new Map<string, T>();
    parts.forEach(part => part.forEach((row, id) => all.set(id, row)));
    set(Array.from(all.values()));
  };
  sync?.(false);
  const unsubs = queries.map((q, i) => {
    let generation = 0;
    let stop: Unsubscribe = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 4000;
    const listen = () => {
      const current = ++generation;
      stop();
      const retry = () => {
        if (timer || current !== generation) return;
        timer = setTimeout(() => {
          timer = undefined;
          if (current === generation) listen();
        }, delay);
        delay = Math.min(60000, delay * 2);
      };
      // The SDK recovers active listeners itself, including long transport backoff.
      // Restart only after its terminal error callback, never on cache evidence.
      stop = onSnapshot(q, { includeMetadataChanges: true }, snap => {
        if (current !== generation) return;
        ready[i] = !snap.metadata.fromCache && !(sync && snap.metadata.hasPendingWrites);
        if (!ready[i]) {
          sync?.(false);
          return;
        }
        clearTimeout(timer);
        timer = undefined;
        delay = 4000;
        parts[i] = new Map(snap.docs.map(d => [d.id, { ...(d.data() as T), id: d.id }]));
        emit();
        sync?.(ready.every(Boolean));
      }, error => {
        if (current !== generation) return;
        clearTimeout(timer);
        timer = undefined;
        ready[i] = false;
        sync?.(false);
        parts[i].clear();
        emit();
        if (sync && error.code !== 'permission-denied' && error.code !== 'unauthenticated') retry();
      });
    };
    listen();
    return () => { ++generation; clearTimeout(timer); stop(); };
  });
  return () => unsubs.forEach(u => u());
}

export interface OpsSetters {
  adminRevoked?: () => void;
  bookings?: Setter<any>;
  invoices?: Setter<any>;
  serviceTickets?: Setter<any>;
  enquiries?: Setter<any>;
  opsSynced?: (ready:boolean)=>void;
  enquiriesSynced?: (ready: boolean) => void;
  emergencyRequests?: Setter<any>;
  notifications?: Setter<AppNotification>;
}

export function subscribeUserOps(uid: string, isAdmin: boolean, set: OpsSetters, db?: Firestore): Unsubscribe {
  return live(s => {
    bind(s);
    return subscribeOps(uid, isAdmin, set, db ?? s.db);
  });
}

function subscribeOps(uid: string, isAdmin: boolean, set: OpsSetters, db: Firestore): Unsubscribe {
  if (!isAdmin) return subscribeQueues(uid, false, set, db);

  // A query need not emit when only admins/{uid} changes. Watch the grant itself
  // and never start (or resume) privileged listeners on cache evidence alone.
  let closed = false;
  let queues: Unsubscribe | undefined;
  let stopGrant: Unsubscribe = () => {};
  const suspend = () => {
    queues?.();
    queues = undefined;
    set.opsSynced?.(false);
    set.enquiriesSynced?.(false);
  };
  const revoke = () => {
    if (closed) return;
    closed = true;
    stopGrant();
    suspend();
    set.bookings?.([]);
    set.invoices?.([]);
    set.serviceTickets?.([]);
    set.enquiries?.([]);
    set.emergencyRequests?.([]);
    set.notifications?.([]);
    set.adminRevoked?.();
  };
  stopGrant = onSnapshot(
    doc(db, 'admins', uid),
    { includeMetadataChanges: true },
    snapshot => {
      if (closed) return;
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        suspend();
        return;
      }
      // Follow Firestore: a missing or disabled grant does not authorize admin queues.
      const allowed = snapshot.exists() && snapshot.get('active') !== false;
      if (!allowed) return revoke();
      queues ??= subscribeQueues(uid, true, set, db);
    },
    revoke,
  );
  return () => {
    closed = true;
    stopGrant();
    queues?.();
  };
}

function subscribeQueues(uid: string, isAdmin: boolean, set: OpsSetters, db: Firestore): Unsubscribe {
  const c = (name: string) => collection(db, name);
  const mine = (name: string, field = 'userId') =>
    query(c(name), where(field, '==', uid));
  const all = (name: string) => query(c(name));

  const unsubs: Unsubscribe[] = [];
  const add = (queries: Query[], setter?: Setter<any>, sync?: (ready: boolean) => void) => {
    if (setter) unsubs.push(mergedListener(queries, setter, sync));
  };

  const synced=new Set<string>()
  const syncFor=(name:string)=>set.opsSynced?(ready:boolean)=>{
    if(ready)synced.add(name);else synced.delete(name)
    set.opsSynced?.(synced.size===4)
  }:undefined
  add(isAdmin ? [all('bookings')] : [mine('bookings'), mine('bookings', 'stayOwnerId')], set.bookings, syncFor('bookings'));
  add(isAdmin ? [all('invoices')] : [mine('invoices'), mine('invoices', 'payeeId')], set.invoices, syncFor('invoices'));
  add(
    isAdmin ? [all('serviceTickets')] : [mine('serviceTickets'), mine('serviceTickets', 'providerOwnerId')],
    set.serviceTickets, syncFor('serviceTickets')
  );
  add(
    isAdmin ? [all('enquiries')] : [mine('enquiries'), mine('enquiries', 'targetOwnerId')],
    set.enquiries, set.enquiriesSynced ?? (() => {})
  );
  add(isAdmin ? [all('emergencyRequests')] : [mine('emergencyRequests', 'userId')], set.emergencyRequests, syncFor('emergencyRequests'));

  if (set.notifications) {
    const notes = set.notifications;
    let stop: Unsubscribe = () => {}, timer: ReturnType<typeof setTimeout> | undefined, delay = 4000, closed = false;
    const listen = () => {
      stop = onSnapshot(
        query(collection(db, 'users', uid, 'notifications'), orderBy('createdAt', 'desc'), limit(30)),
        (snap) => {
          delay = 4000;
          notes(snap.docs.map((d) => ({ id: d.id, read: false, ...(d.data() as any) })));
        },
        (error) => {
          // An outage must not look like an empty inbox: keep what is shown and listen again.
          if (closed) return;
          if (error.code === 'permission-denied' || error.code === 'unauthenticated') return notes([]);
          timer = setTimeout(listen, delay);
          delay = Math.min(60000, delay * 2);
        }
      );
    };
    listen();
    unsubs.push(() => { closed = true; clearTimeout(timer); stop(); });
  }
  return () => unsubs.forEach((u) => u());
}

export async function markNotificationRead(uid: string, noteId: string): Promise<void> {
  const s = await firebase();
  bind(s);
  await updateDoc(doc(s.db, 'users', uid, 'notifications', noteId), { read: true });
}
