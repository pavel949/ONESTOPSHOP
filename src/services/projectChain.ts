import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { advanceDeal, buildDeveloperBody, buildProjectUpdateBody } from '../domain/deals';
import type { Deal, DealStage, DeveloperProfile, ProjectUpdate } from '../types';

/** Developers: visitors read published ones, admins read all. */
export async function fetchDevelopers(isAdmin = false, destinationId?: string): Promise<DeveloperProfile[]> {
  try {
    const parts = [
      ...(isAdmin ? [] : [where('status', '==', 'published')]),
      ...(destinationId ? [where('destinationId', '==', destinationId)] : []),
      limit(200),
    ];
    const snap = await getDocs(query(collection(db, 'developers'), ...parts));
    return snap.docs.map((d) => d.data() as DeveloperProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'developers');
  }
}

export async function saveDeveloper(
  input: Parameters<typeof buildDeveloperBody>[0],
  isNew: boolean
): Promise<DeveloperProfile> {
  const body = buildDeveloperBody(input);
  try {
    if (isNew) {
      await setDoc(doc(db, 'developers', body.id), { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    } else {
      // Rules compare createdAt with the stored value, so an update must not rewrite it.
      const { createdAt: _c, ...rest } = body as DeveloperProfile & { createdAt?: unknown };
      await updateDoc(doc(db, 'developers', body.id), { ...rest, updatedAt: serverTimestamp() });
    }
    return body;
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `developers/${body.id}`);
  }
}

export async function deleteDeveloper(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'developers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `developers/${id}`);
  }
}

/** Progress feed of one project, newest first. */
export async function fetchProjectUpdates(propertyId: string): Promise<ProjectUpdate[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'properties', propertyId, 'updates'), orderBy('date', 'desc'), limit(100))
    );
    return snap.docs.map((d) => d.data() as ProjectUpdate);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/updates`);
  }
}

export async function addProjectUpdate(
  propertyId: string,
  ownerId: string,
  input: Parameters<typeof buildProjectUpdateBody>[3]
): Promise<ProjectUpdate> {
  const id = `upd_${Date.now()}`;
  const body = buildProjectUpdateBody(id, propertyId, ownerId, input);
  try {
    await setDoc(doc(db, 'properties', propertyId, 'updates', body.id), {
      ...body,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return body;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `properties/${propertyId}/updates/${body.id}`);
  }
}

export async function deleteProjectUpdate(propertyId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'properties', propertyId, 'updates', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `properties/${propertyId}/updates/${id}`);
  }
}

/** Deals visible to the caller: the buyer's own, the project owner's, or all for an admin. */
export async function fetchDeals(uid: string, isAdmin: boolean): Promise<Deal[]> {
  try {
    const col = collection(db, 'deals');
    const q = isAdmin ? query(col, limit(300)) : query(col, where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Deal);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'deals');
  }
}

/** Moves a deal one step along the pipeline. The history only ever grows. */
export async function moveDeal(deal: Deal, to: DealStage, byUid: string, agreedPriceUsd?: number): Promise<Deal> {
  const moved = advanceDeal(deal, to, byUid, new Date().toISOString());
  const next: Deal = agreedPriceUsd && agreedPriceUsd > 0 ? { ...moved, agreedPriceUsd } : moved;
  try {
    await updateDoc(doc(db, 'deals', deal.id), {
      stage: next.stage,
      stageHistory: next.stageHistory,
      ...(next.agreedPriceUsd ? { agreedPriceUsd: next.agreedPriceUsd } : {}),
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.id}`);
  }
}
