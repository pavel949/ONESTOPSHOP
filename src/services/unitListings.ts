import { unitKeyPath } from './unitKeys';
import type { Timestamp } from 'firebase/firestore';
import { getAllPages } from './firestoreService';
import { OperationType, handleFirestoreError } from '../firebaseErrors';
import type { ApprovalStatus, PhysicalUnit } from '../types';
import { listingId, type ListingBody } from '../domain/unitListing';

import { canonicalUnitCode, sameUnit, unitAddressKey } from '../domain/unitRegistry';
import { firebase, type FirestoreSdk, type Sdk } from '../firebaseLazy';
// Firebase SDK bindings, filled on first use so this module stays out of the first-paint bundle.
let runTransaction!: FirestoreSdk['runTransaction'];
let doc!: FirestoreSdk['doc'];
let collection!: FirestoreSdk['collection'];
let getDocsFromServer!: FirestoreSdk['getDocsFromServer'];
let getDocFromServer!: FirestoreSdk['getDocFromServer'];
let limit!: FirestoreSdk['limit'];
let query!: FirestoreSdk['query'];
let serverTimestamp!: FirestoreSdk['serverTimestamp'];
let setDoc!: FirestoreSdk['setDoc'];
let where!: FirestoreSdk['where'];
let db!: Sdk['db'];
async function sdk() {
  const s = await firebase();
  ({ runTransaction, doc, collection, getDocsFromServer, getDocFromServer, limit, query, serverTimestamp, setDoc, where } = s.fs);
  db = s.db;
}


export class ListingIdentityConflict extends Error {}

export class ListingVersionConflict extends Error {}

export type UnitListing = PhysicalUnit & { physicalUnitId?: string; approvalStatus: ApprovalStatus; updatedAt?: Timestamp };

const col = (propertyId: string) => collection(db, 'properties', propertyId, 'listings');

/** Approved units only. This is the query the public is allowed to run. */
export async function fetchApprovedListings(propertyId: string): Promise<UnitListing[]> {
  await sdk();
  try {
    const rows = await getAllPages<UnitListing>(col(propertyId).path, where('approvalStatus', '==', 'approved'));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

export async function fetchMyListings(propertyId: string, uid: string): Promise<UnitListing[]> {
  await sdk();
  try {
    const rows = await getAllPages<UnitListing>(col(propertyId).path, where('ownerId', '==', uid));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/listings`);
  }
}

/** Everything, including pending. Only the project owner and admins pass the rules. */
export async function fetchAllListings(propertyId: string): Promise<UnitListing[]> {
  await sdk();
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
  await sdk();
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
        getDocsFromServer(owned),
      ]);
      if (!existing.empty) checkIdentity(existing.docs[0].data() as UnitListing, body);
      if (!existing.empty || byCode.docs.some(row => sameUnit(row.data() as UnitListing, body))) {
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
      tx.set(ref, { ...body, id, ...(snap.get('physicalUnitId') ? {physicalUnitId: snap.get('physicalUnitId')} : {}), createdAt: snap.get('createdAt'), updatedAt: serverTimestamp() });
    });
  } catch (err) {
    if (err instanceof ListingIdentityConflict || err instanceof ListingVersionConflict) throw err;
    handleFirestoreError(err, OperationType.WRITE, ref.path);
  }
}

export async function moderateListing(propertyId: string, id: string, status: ApprovalStatus, expected: UnitListing): Promise<void> {
  await sdk();
  return commitModeration(propertyId,id,status,expected,true);
}

class MissingPhysicalRecord extends ListingIdentityConflict {}
async function commitModeration(propertyId:string,id:string,status:ApprovalStatus,expected:UnitListing,retry:boolean):Promise<void>{
  await sdk();
  const ref = doc(db, 'properties', propertyId, 'listings', id);
  let proposedKey: string | undefined;
  try {
    if (expected?.approvalStatus !== 'pending' || !['approved', 'rejected'].includes(status)) throw new ListingVersionConflict();
    const key = unitAddressKey(expected);
    const index = doc(db, unitKeyPath(propertyId,key));
    const project = doc(db, 'properties', propertyId);
    let candidate: string | undefined;
    if (status === 'approved') {
      if (!canonicalUnitCode(expected.unitCode)) throw new ListingIdentityConflict();
      if (!expected.buildingId && !(await getDocsFromServer(query(collection(project, 'buildings'), limit(1)))).empty)
        throw new ListingIdentityConflict();
      if (!(await getDocFromServer(index)).get(key)) {
        // The original project grid and imports can have arbitrary historical IDs.
        const old = await getAllPages<PhysicalUnit>(collection(project,'units').path,
          ...(expected.buildingId ? [where('buildingId','==',expected.buildingId)] : []));
        const matches = old.filter(row => sameUnit(row.data, expected));
        if (matches.length > 1) throw new ListingIdentityConflict();
        candidate = matches[0]?.id;
      }
    }
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const current = snap.data() as UnitListing | undefined;
      checkVersion(current, expected, propertyId, id);
      if (status === 'rejected') {
        tx.update(ref, { approvalStatus: status, updatedAt: serverTimestamp() });
        return;
      }
      const unit = current!;
      const [pointer, parent] = await Promise.all([tx.get(index), tx.get(project)]);
      if (parent.get('approvalStatus') !== 'approved') throw new ListingIdentityConflict();
      if (unit.buildingId && !(await tx.get(doc(project,'buildings', unit.buildingId))).exists()) throw new ListingIdentityConflict();
      proposedKey = pointer.get(key) ? undefined : key;
      const physicalUnitId = pointer.get(key) ?? candidate ?? key;
      if (unit.physicalUnitId && physicalUnitId !== unit.physicalUnitId) throw new ListingIdentityConflict();
      const physicalRef = doc(project, 'units', physicalUnitId);
      const existing = (await tx.get(physicalRef)).data() as PhysicalUnit | undefined;
      if (existing) {
        if (!sameUnit(existing, unit) || existing.status !== 'available' ||
            (existing.floor != null && unit.floor != null && existing.floor !== unit.floor) ||
            (existing.areaSqm != null && unit.areaSqm != null && Math.abs(existing.areaSqm - unit.areaSqm) > 0.5))
          throw new ListingIdentityConflict();
      } else {
        if (pointer.get(key) || candidate || unit.physicalUnitId) throw new MissingPhysicalRecord();
        // Physical metadata belongs to the project. Seller prices never become shared rates.
        const details = Object.fromEntries((['buildingId','phaseId','floor','bedrooms','bathrooms','areaSqm','viewType'] as const)
          .filter(k => unit[k] != null).map(k => [k,unit[k]]));
        tx.set(physicalRef, { id:physicalUnitId, propertyId, ownerId:parent.get('ownerId'), ...details,
          unitCode:unit.unitCode, status:'available', offers:[], createdAt:serverTimestamp(), updatedAt:serverTimestamp() });
      }
      if (!pointer.get(key)) tx.set(index,{[key]:physicalUnitId},{merge:true});
      tx.update(ref, { physicalUnitId, approvalStatus: status, updatedAt: serverTimestamp() });
    });
  } catch (err) {
    // Re-read index and unit after a concurrent batch first registered this address.
    // A persistent dangling pointer remains a conflict, never create a second unit.
    // Rules may reject a conflicting immutable index write before the SDK
    // detects the transaction conflict. Retry once only if a new mapping exists.
    if (retry && proposedKey && (err as {code?:string})?.code === 'permission-denied') {
      const fresh = await getDocFromServer(doc(db, unitKeyPath(propertyId,proposedKey)));
      if (fresh.get(proposedKey)) return commitModeration(propertyId,id,status,expected,false);
    }
    if(retry&&err instanceof MissingPhysicalRecord)return commitModeration(propertyId,id,status,expected,false);
    if (err instanceof ListingIdentityConflict || err instanceof ListingVersionConflict) throw err;
    handleFirestoreError(err, OperationType.UPDATE, ref.path);
  }
}

export async function removeListing(propertyId: string, id: string, expected: UnitListing): Promise<void> {
  await sdk();
  const ref = doc(db, 'properties', propertyId, 'listings', id);
  try {
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      checkVersion(snap.data() as UnitListing | undefined, expected, propertyId, id);
      tx.delete(ref);
    });
  } catch (err) {
    if (err instanceof ListingIdentityConflict || err instanceof ListingVersionConflict) throw err;
    handleFirestoreError(err, OperationType.DELETE, ref.path);
  }
}
