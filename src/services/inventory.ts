import { allocateRoom, roomBase, roomPages, type Occupancy } from '../domain/roomCapacity';
import { stayRange } from '../domain/realEstate';
import type { WriteBatch } from 'firebase/firestore';

import { dateAvailability, rangeAvailability, watchInventory } from './inventoryAvailability';
import { firebase, type FirestoreSdk, type Sdk } from '../firebaseLazy';
// Firebase SDK bindings, filled on first use so this module stays out of the first-paint bundle.
let collection!: FirestoreSdk['collection'];
let deleteDoc!: FirestoreSdk['deleteDoc'];
let doc!: FirestoreSdk['doc'];
let getDocs!: FirestoreSdk['getDocs'];
let limit!: FirestoreSdk['limit'];
let query!: FirestoreSdk['query'];
let serverTimestamp!: FirestoreSdk['serverTimestamp'];
let where!: FirestoreSdk['where'];
let auth!: Sdk['auth'];
let db!: Sdk['db'];
async function sdk() {
  const s = await firebase();
  ({ collection, deleteDoc, doc, getDocs, limit, query, serverTimestamp, where } = s.fs);
  auth = s.auth;
  db = s.db;
}


/**
 * Anti-overbooking ledger. Every booked night is a create-only document
 * `inventoryLocks/{resourceId}__{YYYY-MM-DD}`; Firestore rules forbid overwriting, so two
 * reservations of the same night cannot both commit. Resources with several identical units
 * (availableCount > 1) use one lock series per physical unit: `{base}_u1`, `{base}_u2`, …
 */
const MAX_LOCKED_NIGHTS = 480;

export class InventoryUnavailableError extends Error {
  constructor(public readonly unavailableDates: string[]) {
    super(`Dates no longer available: ${unavailableDates.slice(0, 3).join(', ')}`);
    this.name = 'InventoryUnavailableError';
  }
}

function safeKey(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
}

export function inventoryResourceId(listingId: string, unitName?: string): string {
  return unitName ? `${safeKey(listingId)}_${safeKey(unitName).slice(0, 30)}` : safeKey(listingId);
}

/** Nights covered by a stay: [checkIn, checkIn + duration). Months are expanded to calendar days. */
export function nightsFor(checkInDate: string, count: number, unit: 'days' | 'months'): string[] {
  const range = stayRange(checkInDate, count, unit);
  if (!range || range.days > MAX_LOCKED_NIGHTS) throw new RangeError('Invalid inventory interval');
  const start = new Date(range.start);
  const end = new Date(range.end);
  const nights: string[] = [];
  for (const d = new Date(start); d < end && nights.length < MAX_LOCKED_NIGHTS; d.setUTCDate(d.getUTCDate() + 1)) {
    nights.push(d.toISOString().slice(0, 10));
  }
  return nights;
}

async function lockedNights(resourceId: string, from: string, through = '9999-12-31'): Promise<Set<string>> {
  await sdk();
  return new Set((await rangeAvailability(resourceId, from, through)).map(row => row.slot));
}

/** Nights on which every physical unit of the resource is taken — for calendars. */
export async function fetchFullyBookedNights(base: string, capacity = 1): Promise<Set<string>> {
  await sdk();
  const today = new Date().toISOString().slice(0, 10);
  let full: Set<string> | undefined;
  for (const page of roomPages(base, capacity)) {
    const sets = await Promise.all(page.map(resource => lockedNights(resource, today)));
    for (const nights of sets) {
      if (!full) full = nights;
      else for (const night of full) if (!nights.has(night)) full.delete(night);
      if (!full.size) return full;
    }
  }
  return full ?? new Set<string>();
}

/**
 * Picks a free physical unit for every night and stages the lock writes in `batch`.
 * Throws InventoryUnavailableError when any night is fully booked.
 */
export async function stageInventoryLocks(params: {
  batch: WriteBatch;
  reserved?: Set<string>;
  base: string;
  capacity?: number;
  nights: string[];
  bookingId: string;
  userId: string;
}): Promise<void> {
  await sdk();
  const { batch, base, nights, bookingId, userId } = params;
  if (nights.length === 0) return;
  const sorted = [...nights].sort();
  const resourceId = await allocateRoom(base, params.capacity ?? 1, async resource => {
    const taken = await lockedNights(resource, sorted[0], sorted[sorted.length - 1]);
    const busy: Occupancy = new Map();
    for (const night of nights) {
      const id = resource + '__' + night;
      if (taken.has(night) || params.reserved?.has(id)) busy.set(night, new Set([id]));
    }
    return busy;
  });
  if (!resourceId) throw new InventoryUnavailableError(nights);
  for (const night of nights) {
    params.reserved?.add(resourceId + '__' + night);
    batch.set(doc(db, 'inventoryLocks', `${resourceId}__${night}`), {
      resourceId,
      slot: night,
      bookingId,
      userId,
      createdAt: serverTimestamp(),
    });
  }
}

/** Frees the nights of a cancelled booking. Best effort: the server sweeper also cleans up. */
export async function releaseInventoryLocks(bookingId: string): Promise<void> {
  await sdk();
  try {
    const uid = auth?.currentUser?.uid;
    if (!uid) return;
    const snap = await getDocs(query(collection(db, 'inventoryLocks'), where('bookingId', '==', bookingId), where('userId', '==', uid), limit(500)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  } catch (err) {
    console.warn('Inventory release deferred to server sweeper');
  }
}

export function isPermissionConflict(err: unknown): boolean {
  const msg = String((err as Error)?.message || err);
  return msg.includes('permission') || msg.includes('PERMISSION_DENIED');
}

/**
 * Resources that have at least one night booked on `date` (unit suffix `_uN` stripped). Used by
 * "who is free on this date" filters; the booking write still takes the authoritative lock.
 */
export async function fetchResourcesLockedOn(date: string): Promise<Set<string>> {
  await sdk();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Set();
  return new Set((await dateAvailability(date)).map(row => roomBase(row.resourceId)));
}

/** Live calendar for an open catalog. Cached snapshots cannot confirm availability. */
export function watchResourcesLockedOn(
  date: string,
  receive: (busy: Set<string> | null) => void,
  intervalMs?: number,
): () => void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    receive(null);
    return () => {};
  }
  return watchInventory(
    async signal => new Set((await dateAvailability(date, signal)).map(row => roomBase(row.resourceId))),
    receive,
    intervalMs,
  );
}
