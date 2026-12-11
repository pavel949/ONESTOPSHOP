import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import type { ApprovalStatus, PhysicalUnit } from '../types';
import type { ListingBody } from '../domain/unitListing';

export type UnitListing = PhysicalUnit & { approvalStatus: ApprovalStatus };

const col = (propertyId: string) => collection(db, 'properties', propertyId, 'listings');

/** Approved units only. This is the query the public is allowed to run. */
export async function fetchApprovedListings(propertyId: string): Promise<UnitListing[]> {
  try {
    const snap = await getDocs(query(col(propertyId), where('approvalStatus', '==', 'approved'), limit(200)));
    return snap.docs.map((d) => d.data() as UnitListing);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

export async function fetchMyListings(propertyId: string, uid: string): Promise<UnitListing[]> {
  try {
    const snap = await getDocs(query(col(propertyId), where('ownerId', '==', uid), limit(50)));
    return snap.docs.map((d) => d.data() as UnitListing);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

/** Everything, including pending. Only the project owner and admins pass the rules. */
export async function fetchAllListings(propertyId: string): Promise<UnitListing[]> {
  try {
    const snap = await getDocs(query(col(propertyId), limit(400)));
    return snap.docs.map((d) => d.data() as UnitListing);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

/** Creates the listing, or sends an existing one of the same owner and unit back to moderation. */
export async function saveUnitListing(body: ListingBody): Promise<void> {
  const ref = doc(db, 'properties', body.propertyId, 'listings', body.id);
  try {
    const mine = await getDocs(query(col(body.propertyId), where('ownerId', '==', body.ownerId), limit(50)));
    const existing = mine.docs.find((d) => d.id === body.id);
    if (existing) {
      // Full replace keeps the old createdAt, so fields dropped by the edit (a removed rent offer) really go away.
      await setDoc(ref, { ...body, createdAt: existing.data().createdAt, updatedAt: serverTimestamp() });
    } else {
      await setDoc(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  } catch (err) {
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
