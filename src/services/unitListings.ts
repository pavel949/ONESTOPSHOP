import {
  documentId,
  deleteDoc,
  doc,
  collection,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getAllPages } from './firestoreService';
import { db, OperationType, handleFirestoreError } from '../firebase';
import type { ApprovalStatus, PhysicalUnit } from '../types';
import type { ListingBody } from '../domain/unitListing';

export class ListingIdentityConflict extends Error {}

export type UnitListing = PhysicalUnit & { approvalStatus: ApprovalStatus };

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

/** Creates the listing, or sends an existing one of the same owner and unit back to moderation. */
export async function saveUnitListing(body: ListingBody): Promise<void> {
  const ref = doc(db, 'properties', body.propertyId, 'listings', body.id);
  try {
    const mine = await getDocs(query(col(body.propertyId), where('ownerId', '==', body.ownerId), where(documentId(), '==', body.id)));
    const existing = mine.docs.find((d) => d.id === body.id);
    if (existing) {
      // Legacy IDs omit the building and normalize punctuation. Never overwrite a different unit.
      const previous = existing.data();
      if (previous.unitCode !== body.unitCode || (previous.buildingId ?? '') !== (body.buildingId ?? '')) {
        throw new ListingIdentityConflict();
      }
      // Full replace keeps the old createdAt, so fields dropped by the edit (a removed rent offer) really go away.
      await setDoc(ref, { ...body, createdAt: existing.data().createdAt, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
    if (err instanceof ListingIdentityConflict) throw err;
    handleFirestoreError(err, OperationType.WRITE, `properties/${body.propertyId}/listings/${body.id}`);
  }
}

export async function moderateListing(propertyId: string, id: string, status: ApprovalStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'properties', propertyId, 'listings', id), {
      approvalStatus: status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `properties/${propertyId}/listings/${id}`);
  }
}

export async function removeListing(propertyId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'properties', propertyId, 'listings', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `properties/${propertyId}/listings/${id}`);
  }
}
