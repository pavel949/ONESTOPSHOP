import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
import { advanceDeal, buildDeveloperBody } from '../domain/deals';
import { becomesOwnerAt, buildDocumentBody, buildOwnerBody, buildPostBody, todayIso, type PostInput } from '../domain/projectContent';
import { buildEntryBody, type EntryInput } from '../domain/dealRoom';
import type { ConstructionStage, Deal, DealEntry, DealEntryStatus, DealStage, DeveloperProfile, DocumentRecord, ProjectUpdate } from '../types';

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

/**
 * The feed of one project. Visitors must ask for public posts only (the rules require the filter);
 * owners and admins read everything. Sorting and expiry are applied by `visibleUpdates`.
 */
export async function fetchProjectUpdates(propertyId: string, includeOwners = false): Promise<ProjectUpdate[]> {
  try {
    const col = collection(db, 'properties', propertyId, 'updates');
    const q = includeOwners
      ? query(col, orderBy('date', 'desc'), limit(150))
      : query(col, where('audience', '==', 'public'), limit(150));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ProjectUpdate);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/updates`);
  }
}

/** One post to one or several projects. Several posts from one call share a batch id. */
export async function addProjectPost(
  targets: Array<{ propertyId: string; ownerId: string }>,
  input: PostInput,
  /** Moves a phase forward in the same write when the post reports a further stage. */
  phaseMove?: { propertyId: string; phaseId: string; stage: ConstructionStage }
): Promise<ProjectUpdate[]> {
  if (!targets.length) return [];
  const batchId = targets.length > 1 ? `batch_${Date.now()}` : undefined;
  const bodies = targets.map((t, i) =>
    buildPostBody(`upd_${Date.now()}_${i}`, t.propertyId, t.ownerId, { ...input, batchId })
  );
  try {
    const batch = writeBatch(db);
    for (const b of bodies) {
      batch.set(doc(db, 'properties', b.propertyId, 'updates', b.id), {
        ...b,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    if (phaseMove) {
      batch.update(doc(db, 'properties', phaseMove.propertyId, 'phases', phaseMove.phaseId), {
        constructionStage: phaseMove.stage,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return bodies;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `properties/${targets[0].propertyId}/updates`);
  }
}

export async function deleteProjectUpdate(propertyId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'properties', propertyId, 'updates', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `properties/${propertyId}/updates/${id}`);
  }
}

export async function fetchProjectDocuments(propertyId: string, includeOwners = false): Promise<DocumentRecord[]> {
  try {
    const col = collection(db, 'properties', propertyId, 'documents');
    const q = includeOwners ? query(col, limit(100)) : query(col, where('audience', '==', 'public'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DocumentRecord);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/documents`);
  }
}

export async function addProjectDocument(
  propertyId: string,
  ownerId: string,
  input: Parameters<typeof buildDocumentBody>[3]
): Promise<DocumentRecord> {
  const body = buildDocumentBody(`doc_${Date.now()}`, propertyId, ownerId, input);
  try {
    await setDoc(doc(db, 'properties', propertyId, 'documents', body.id), {
      ...body,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return body;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `properties/${propertyId}/documents/${body.id}`);
  }
}

export async function deleteProjectDocument(propertyId: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'properties', propertyId, 'documents', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `properties/${propertyId}/documents/${id}`);
  }
}

/** True when this person bought in the project (an owners record exists). Never throws: a failed read means no access. */
export async function fetchIsProjectOwner(propertyId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'properties', propertyId, 'owners', uid));
    return snap.exists();
  } catch {
    return false;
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

/**
 * Moves a deal one step along the pipeline. The history only ever grows. When the deal reaches the
 * contract the buyer joins the project's owners, which opens the owners-only content for them.
 */
export async function moveDeal(deal: Deal, to: DealStage, byUid: string, agreedPriceUsd?: number): Promise<Deal> {
  const moved = advanceDeal(deal, to, byUid, new Date().toISOString());
  const next: Deal = agreedPriceUsd && agreedPriceUsd > 0 ? { ...moved, agreedPriceUsd } : moved;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'deals', deal.id), {
      stage: next.stage,
      stageHistory: next.stageHistory,
      ...(next.agreedPriceUsd ? { agreedPriceUsd: next.agreedPriceUsd } : {}),
      updatedAt: serverTimestamp(),
    });
    if (becomesOwnerAt(next.stage)) {
      const ownerRef = doc(db, 'properties', deal.projectId, 'owners', deal.userId);
      if (!(await getDoc(ownerRef)).exists()) {
        batch.set(ownerRef, {
          ...buildOwnerBody(deal.userId, deal.projectId, deal.id, deal.unitId, todayIso()),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.id}`);
  }
}

// ---------------------------------------------------------------- deal room

/** Entries of one deal. A buyer must filter by their own id (the rules check the query); admins read all. */
export async function fetchDealEntries(dealId: string, uid: string, isAdmin: boolean): Promise<DealEntry[]> {
  try {
    const col = collection(db, 'deals', dealId, 'entries');
    const snap = await getDocs(isAdmin ? query(col, limit(300)) : query(col, where('userId', '==', uid), limit(300)));
    return snap.docs.map((d) => d.data() as DealEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `deals/${dealId}/entries`);
  }
}

export async function addDealEntry(deal: Deal, input: EntryInput): Promise<DealEntry> {
  const id = `e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const body = buildEntryBody(id, deal, input);
  try {
    await setDoc(doc(db, 'deals', deal.id, 'entries', body.id), { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return body;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `deals/${deal.id}/entries/${body.id}`);
  }
}

export async function setDealEntryStatus(entry: DealEntry, status: DealEntryStatus): Promise<DealEntry> {
  try {
    await updateDoc(doc(db, 'deals', entry.dealId, 'entries', entry.id), { status, updatedAt: serverTimestamp() });
    return { ...entry, status };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `deals/${entry.dealId}/entries/${entry.id}`);
  }
}

export async function deleteDealEntry(entry: DealEntry): Promise<void> {
  try {
    await deleteDoc(doc(db, 'deals', entry.dealId, 'entries', entry.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `deals/${entry.dealId}/entries/${entry.id}`);
  }
}

/** The project document, for flows that need its class and legal profile (rental onboarding). */
export async function fetchProjectById(propertyId: string): Promise<import('../types').PropertyComplex | null> {
  try {
    const snap = await getDoc(doc(db, 'properties', propertyId));
    return snap.exists() ? (snap.data() as import('../types').PropertyComplex) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `properties/${propertyId}`);
  }
}
