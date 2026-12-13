import {
  runTransaction,
  doc,
  collection,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  type Timestamp,
  where,
} from 'firebase/firestore';
import { getAllPages } from './firestoreService';
import { db, OperationType, handleFirestoreError } from '../firebase';
import type { ApprovalStatus, PhysicalUnit } from '../types';
import { listingId, type ListingBody } from '../domain/unitListing';

export class ListingIdentityConflict extends Error {}

export class ListingVersionConflict extends Error {}

export type UnitListing = PhysicalUnit & { approvalStatus: ApprovalStatus; updatedAt?: Timestamp };

const col = (propertyId: string) => collection(db, 'properties', propertyId, 'listings');

/** Approved units only. This is the query the public is allowed to run. */
export async function fetchApprovedListings(propertyId: string): Promise<UnitListing[]> {
  try {
    const rows = await getAllPages<UnitListing>(col(propertyId).path, where('approvalStatus', '==', 'approved'));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

export async function fetchMyListings(propertyId: string, uid: string): Promise<UnitListing[]> {
  try {
    const rows = await getAllPages<UnitListing>(col(propertyId).path, where('ownerId', '==', uid));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

/** Everything, including pending. Only the project owner and admins pass the rules. */
export async function fetchAllListings(propertyId: string): Promise<UnitListing[]> {
  try {
    const rows = await getAllPages<UnitListing>(col(propertyId).path);
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

// Compare the displayed snapshot on every transaction retry. Never rebase a user's
// action onto a newer record just because the SDK retried the transaction.
function checkVersion(current: UnitListing | undefined, expected: UnitListing | undefined, propertyId: string, id: string) {
  if (!current || !expected || current.id !== id || expected.id !== id ||
      current.propertyId !== propertyId || expected.propertyId !== propertyId ||
      current.ownerId !== expected.ownerId || current.unitCode !== expected.unitCode ||
      current.buildingId !== expected.buildingId || current.approvalStatus !== expected.approvalStatus ||
      !expected.updatedAt || !current.updatedAt?.isEqual(expected.updatedAt)) {
    throw new ListingVersionConflict();
  }
}

function checkIdentity(previous: UnitListing, body: ListingBody) {
  // Legacy IDs normalize punctuation and omit the building.
  if (previous.ownerId !== body.ownerId || previous.unitCode !== body.unitCode ||
      (previous.buildingId ?? '') !== (body.buildingId ?? '')) throw new ListingIdentityConflict();
}

export async function saveUnitListing(body: ListingBody, expected?: UnitListing): Promise<void> {
  // Older projects have IDs such as u99. The form generates a canonical ID for
  // new listings, but editing must retain the selected document's identity.
  if (expected && (expected.propertyId !== body.propertyId ||
      (expected.id !== body.id && body.id !== listingId(body.ownerId, body.unitCode, body.propertyId, body.buildingId)))) {
    throw new ListingIdentityConflict();
  }
  const id = expected?.id ?? body.id;
  const ref = doc(db, 'properties', body.propertyId, 'listings', id);
  try {
    if (!expected) {
      // Missing documents have no owner and cannot be read by a seller in a
      // transaction. On concurrent creation the rules reject replacing createdAt.
      const owned = query(col(body.propertyId), where('ownerId', '==', body.ownerId));
      const [existing, byCode] = await Promise.all([
        getDocsFromServer(query(owned, where('id', '==', id))),
        getDocsFromServer(query(owned, where('unitCode', '==', body.unitCode))),
      ]);
      if (!existing.empty) checkIdentity(existing.docs[0].data() as UnitListing, body);
      if (!existing.empty || byCode.docs.some(row => (row.get('buildingId') ?? '') === (body.buildingId ?? ''))) {
        throw new ListingVersionConflict();
      }
      await setDoc(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return;
    }
    checkIdentity(expected, body);
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      checkVersion(snap.data() as UnitListing | undefined, expected, body.propertyId, id);
      // Full replace removes offers deliberately cleared by the owner.
      tx.set(ref, { ...body, id, createdAt: snap.get('createdAt'), updatedAt: serverTimestamp() });
    });
  } catch (err) {
    if (err instanceof ListingIdentityConflict || err instanceof ListingVersionConflict) throw err;
    handleFirestoreError(err, OperationType.WRITE, ref.path);
  }
}

export async function moderateListing(propertyId: string, id: string, status: ApprovalStatus, expected: UnitListing): Promise<void> {
  const ref = doc(db, 'properties', propertyId, 'listings', id);
  try {
    if (expected?.approvalStatus !== 'pending' || !['approved', 'rejected'].includes(status)) throw new ListingVersionConflict();
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      checkVersion(snap.data() as UnitListing | undefined, expected, propertyId, id);
      tx.update(ref, { approvalStatus: status, updatedAt: serverTimestamp() });
    });
  } catch (err) {
    if (err instanceof ListingVersionConflict) throw err;
    handleFirestoreError(err, OperationType.UPDATE, ref.path);
  }
}

export async function removeListing(propertyId: string, id: string, expected: UnitListing): Promise<void> {
  const ref = doc(db, 'properties', propertyId, 'listings', id);
  try {
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      checkVersion(snap.data() as UnitListing | undefined, expected, propertyId, id);
      tx.delete(ref);
    });
  } catch (err) {
    if (err instanceof ListingVersionConflict) throw err;
    handleFirestoreError(err, OperationType.DELETE, ref.path);
  }
}
