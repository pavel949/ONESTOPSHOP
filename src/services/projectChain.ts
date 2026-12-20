import type { Transaction } from 'firebase/firestore';
import { OperationType, handleFirestoreError } from '../firebaseErrors';
import { getAllPages } from './firestoreService';
import { advanceDeal, buildDeveloperBody } from '../domain/deals';
import { becomesOwnerAt, buildDocumentBody, buildOwnerBody, buildPostBody, todayIso, type PostInput } from '../domain/projectContent';
import { buildEntryBody, type EntryInput } from '../domain/dealRoom';
import type { ConstructionStage, Deal, DealEntry, DealEntryStatus, DealStage, DeveloperProfile, DocumentRecord, ProjectUpdate } from '../types';
import { firebase, type FirestoreSdk, type Sdk } from '../firebaseLazy';
// Firebase SDK bindings, filled on first use so this module stays out of the first-paint bundle.
let deleteDoc!: FirestoreSdk['deleteDoc'];
let doc!: FirestoreSdk['doc'];
let getDoc!: FirestoreSdk['getDoc'];
let runTransaction!: FirestoreSdk['runTransaction'];
let writeBatch!: FirestoreSdk['writeBatch'];
let serverTimestamp!: FirestoreSdk['serverTimestamp'];
let setDoc!: FirestoreSdk['setDoc'];
let updateDoc!: FirestoreSdk['updateDoc'];
let where!: FirestoreSdk['where'];
let db!: Sdk['db'];
async function sdk() {
  const s = await firebase();
  ({ deleteDoc, doc, getDoc, runTransaction, writeBatch, serverTimestamp, setDoc, updateDoc, where } = s.fs);
  db = s.db;
}


/** Developers: visitors read published ones, admins read all. */
export async function fetchDevelopers(isAdmin = false, destinationId?: string): Promise<DeveloperProfile[]> {
  await sdk();
  try {
    const parts = [
      ...(isAdmin ? [] : [where('status', '==', 'published')]),
      ...(destinationId ? [where('destinationId', '==', destinationId)] : []),
    ];
    return (await getAllPages<DeveloperProfile>('developers', ...parts)).map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'developers');
  }
}

export async function saveDeveloper(
  input: Parameters<typeof buildDeveloperBody>[0],
  isNew: boolean
): Promise<DeveloperProfile> {
  await sdk();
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
  await sdk();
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
  await sdk();
  try {
    const rows = await getAllPages<ProjectUpdate>(`properties/${propertyId}/updates`,
      ...(includeOwners ? [] : [where('audience', '==', 'public')]));
    return rows.map(row => row.data).sort((a, b) => b.date.localeCompare(a.date));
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
  await sdk();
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
  await sdk();
  try {
    await deleteDoc(doc(db, 'properties', propertyId, 'updates', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `properties/${propertyId}/updates/${id}`);
  }
}

export async function fetchProjectDocuments(propertyId: string, includeOwners = false): Promise<DocumentRecord[]> {
  await sdk();
  try {
    const rows = await getAllPages<DocumentRecord>(`properties/${propertyId}/documents`,
      ...(includeOwners ? [] : [where('audience', '==', 'public')]));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${propertyId}/documents`);
  }
}

export async function addProjectDocument(
  propertyId: string,
  ownerId: string,
  input: Parameters<typeof buildDocumentBody>[3]
): Promise<DocumentRecord> {
  await sdk();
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
  await sdk();
  try {
    await deleteDoc(doc(db, 'properties', propertyId, 'documents', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `properties/${propertyId}/documents/${id}`);
  }
}

/** True when this person bought in the project (an owners record exists). Never throws: a failed read means no access. */
export async function fetchIsProjectOwner(propertyId: string, uid: string): Promise<boolean> {
  await sdk();
  try {
    const snap = await getDoc(doc(db, 'properties', propertyId, 'owners', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

/** Buyer's own deals for the buyer screen, all deals for the administrator. */
export async function fetchDeals(uid: string, isAdmin: boolean): Promise<Deal[]> {
  await sdk();
  try {
    const rows = await getAllPages<Deal>('deals',
      ...(isAdmin ? [] : [where('userId', '==', uid)]));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'deals');
  }
}

/**
 * Moves a deal one step along the pipeline. The history only ever grows. When the deal reaches the
 * contract the buyer joins the project's owners, which opens the owners-only content for them.
 */
export async function moveDeal(deal: Deal, to: DealStage, byUid: string, agreedPriceUsd?: number): Promise<Deal> {
  await sdk();
  try {
    return await runTransaction(db, async tx => {
      const ref = doc(db, 'deals', deal.id);
      const current = (await tx.get(ref)).data() as Deal | undefined;
      if (!current || current.stage !== deal.stage || current.agreedPriceUsd !== deal.agreedPriceUsd ||
          current.userId !== deal.userId || current.projectId !== deal.projectId ||
          current.stageHistory.length !== deal.stageHistory.length ||
          current.stageHistory.some((e, i) => e.at !== deal.stageHistory[i].at ||
            e.by !== deal.stageHistory[i].by || e.stage !== deal.stageHistory[i].stage)) {
        throw new ProjectConflict();
      }
      const moved = advanceDeal(current, to, byUid, new Date().toISOString());
      const next = agreedPriceUsd && agreedPriceUsd > 0 ? { ...moved, agreedPriceUsd } : moved;
      if (becomesOwnerAt(next.stage)) {
        const ownerRef = doc(db, 'properties', current.projectId, 'owners', current.userId);
        if (!(await tx.get(ownerRef)).exists()) {
          tx.set(ownerRef, {
            ...buildOwnerBody(current.userId, current.projectId, current.id, current.unitId, todayIso()),
            createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
          });
        }
      }
      tx.update(ref, {
        stage: next.stage, stageHistory: next.stageHistory,
        ...(next.agreedPriceUsd ? { agreedPriceUsd: next.agreedPriceUsd } : {}),
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch (err) {
    if (err instanceof ProjectConflict) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.id}`);
  }
}

class ProjectConflict extends Error {
  constructor() {
    super('Данные сделки изменились, обновите страницу. Deal data is stale. Refresh and review the latest details.');
  }
}

// ---------------------------------------------------------------- deal room

/** Entries of one deal. A buyer must filter by their own id (the rules check the query); admins read all. */
export async function fetchDealEntries(dealId: string, uid: string, isAdmin: boolean): Promise<DealEntry[]> {
  await sdk();
  try {
    const rows = await getAllPages<DealEntry>(`deals/${dealId}/entries`,
      ...(isAdmin ? [] : [where('userId', '==', uid)]));
    return rows.map(row => row.data);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `deals/${dealId}/entries`);
  }
}

export async function addDealEntry(deal: Deal, input: EntryInput): Promise<DealEntry> {
  await sdk();
  const id = `e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const body = buildEntryBody(id, deal, input);
  try {
    await setDoc(doc(db, 'deals', deal.id, 'entries', body.id), { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    return body;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `deals/${deal.id}/entries/${body.id}`);
  }
}

class ConfirmedPayment extends Error {
  constructor() {
    super('Подтверждённый платёж нельзя изменить или удалить. Confirmed payments cannot be changed or deleted.');
  }
}

async function reviewedEntry(tx: Transaction, entry: DealEntry) {
  await sdk();
  const ref = doc(db, 'deals', entry.dealId, 'entries', entry.id);
  const current = (await tx.get(ref)).data() as DealEntry | undefined;
  if (!current || current.status !== entry.status || current.kind !== entry.kind ||
      current.amountUsd !== entry.amountUsd || current.userId !== entry.userId ||
      current.title !== entry.title || current.date !== entry.date) throw new ProjectConflict();
  if (current.kind === 'payment' && current.status === 'paid') throw new ConfirmedPayment();
  return ref;
}

export async function setDealEntryStatus(entry: DealEntry, status: DealEntryStatus): Promise<DealEntry> {
  await sdk();
  try {
    await runTransaction(db, async tx => {
      tx.update(await reviewedEntry(tx, entry), { status, updatedAt: serverTimestamp() });
    });
    return { ...entry, status };
  } catch (err) {
    if (err instanceof ProjectConflict || err instanceof ConfirmedPayment) throw err;
    handleFirestoreError(err, OperationType.UPDATE, `deals/${entry.dealId}/entries/${entry.id}`);
  }
}

export async function deleteDealEntry(entry: DealEntry): Promise<void> {
  await sdk();
  try {
    await runTransaction(db, async tx => {
      tx.delete(await reviewedEntry(tx, entry));
    });
  } catch (err) {
    if (err instanceof ProjectConflict || err instanceof ConfirmedPayment) throw err;
    handleFirestoreError(err, OperationType.DELETE, `deals/${entry.dealId}/entries/${entry.id}`);
  }
}

/** The project document, for flows that need its class and legal profile (rental onboarding). */
export async function fetchProjectById(propertyId: string): Promise<import('../types').PropertyComplex | null> {
  await sdk();
  try {
    const snap = await getDoc(doc(db, 'properties', propertyId));
    return snap.exists() ? (snap.data() as import('../types').PropertyComplex) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `properties/${propertyId}`);
  }
}
