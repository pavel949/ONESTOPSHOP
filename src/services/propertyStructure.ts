import { stageUnitKeys } from './unitKeys';
import { unitAddressKey } from '../domain/unitRegistry';
import type { QueryDocumentSnapshot, DocumentReference, SetOptions } from 'firebase/firestore';
import { OperationType, handleFirestoreError } from '../firebaseErrors';
import {
  buildBuildingBody,
  buildPhaseBody,
  buildResaleUnitBody,
  type PropertyStructure,
  type ResaleRow,
  type PropertyStructureInput,
} from '../domain/propertyBodies';
import type { PhysicalUnit, ProjectBuilding, ProjectPhase } from '../types';
import type { BulkUnitDraft } from '../domain/bulkUnits';
import { firebase, type FirestoreSdk, type Sdk } from '../firebaseLazy';
// Firebase SDK bindings, filled on first use so this module stays out of the first-paint bundle.
let collection!: FirestoreSdk['collection'];
let deleteField!: FirestoreSdk['deleteField'];
let doc!: FirestoreSdk['doc'];
let getDocsFromServer!: FirestoreSdk['getDocsFromServer'];
let documentId!: FirestoreSdk['documentId'];
let orderBy!: FirestoreSdk['orderBy'];
let startAfter!: FirestoreSdk['startAfter'];
let limit!: FirestoreSdk['limit'];
let query!: FirestoreSdk['query'];
let serverTimestamp!: FirestoreSdk['serverTimestamp'];
let writeBatch!: FirestoreSdk['writeBatch'];
let db!: Sdk['db'];
async function sdk() {
  const s = await firebase();
  ({ collection, deleteField, doc, getDocsFromServer, documentId, orderBy, startAfter, limit, query, serverTimestamp, writeBatch } = s.fs);
  db = s.db;
}


export {
  cleanLegal,
  unitExtrasFor,
  type BuildingDraft,
  type PhaseDraft,
  type PropertyStructureInput,
  type UnitExtras,
} from '../domain/propertyBodies';

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

// These reads feed replacement writes. Never compare against an offline or truncated snapshot.
async function structureRows(propertyId: string, part: 'phases' | 'buildings' | 'units') {
  await sdk();
  const ref = collection(db, 'properties', propertyId, part);
  const rows: QueryDocumentSnapshot[] = [];
  const pageSize = 200;
  while (true) {
    const cursor = rows[rows.length - 1];
    const page = await getDocsFromServer(query(
      ref, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(pageSize)
    ));
    rows.push(...page.docs);
    if (page.size < pageSize) return rows;
  }
}

// Both a creation batch and an edit transaction can stage these operations.
type StructureWriter = {
  set(ref: DocumentReference, data: Record<string, unknown>, options?: SetOptions): void;
  update(ref: DocumentReference, data: Record<string, unknown>): void;
  delete(ref: DocumentReference): void;
};

/** Writes phases and buildings; ids that vanished from the draft are deleted. */
export async function stageStructure(
  batch: StructureWriter,
  propertyId: string,
  ownerId: string,
  input: PropertyStructureInput,
  creating = false
): Promise<void> {
  await sdk();
  // A new project's children cannot be read before the parent exists. Stage them
  // with the parent in the same batch. Edits still require a full server read.
  const [phaseSnap, buildingSnap] = creating ? [[], []] : await Promise.all([
    structureRows(propertyId, 'phases'),
    structureRows(propertyId, 'buildings'),
  ]);
  const existingPhases = new Set(phaseSnap.map((d) => d.id));
  const existingBuildings = new Set(buildingSnap.map((d) => d.id));

  if (input.phases.length > 20 || input.buildings.length > 40 ||
      existingPhases.size > 20 || existingBuildings.size > 40) {
    throw new Error('Project exceeds the studio limit of 20 phases or 40 buildings. No structure changes saved.');
  }
  const keepPhases = new Set<string>();
  input.phases.forEach((p, i) => {
    const body = buildPhaseBody(propertyId, ownerId, p, i);
    const id = body.id;
    keepPhases.add(id);
    const ref = doc(db, 'properties', propertyId, 'phases', id);
    if (existingPhases.has(id)) batch.set(ref, { ...body, updatedAt: serverTimestamp() }, { merge: true });
    else batch.set(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  for (const id of existingPhases) if (!keepPhases.has(id)) batch.delete(doc(db, 'properties', propertyId, 'phases', id));

  const keepBuildings = new Set<string>();
  input.buildings.forEach((b, i) => {
    const body = buildBuildingBody(propertyId, ownerId, b, i, keepPhases);
    const id = body.id;
    keepBuildings.add(id);
    const ref = doc(db, 'properties', propertyId, 'buildings', id);
    if (existingBuildings.has(id)) {
      // Replace managed optional fields, retaining createdAt and unrelated legal metadata.
      batch.update(ref, {
        ...body,
        phaseId: body.phaseId ?? deleteField(),
        floors: body.floors ?? deleteField(),
        foreignQuota: body.foreignQuota ?? deleteField(),
        updatedAt: serverTimestamp(),
      });
    }
    else batch.set(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  for (const id of existingBuildings) if (!keepBuildings.has(id)) batch.delete(doc(db, 'properties', propertyId, 'buildings', id));
}

/**
 * A resale listing is one physical apartment or villa, separate from the unit type it came from.
 * Written for every unit type that carries a resale offer and a unit code.
 */
export async function stageResaleUnits(
  batch: StructureWriter,
  propertyId: string,
  ownerId: string,
  rows: ResaleRow[],
  creating = false
): Promise<void> {
  await sdk();
  const snap = creating ? [] : await structureRows(propertyId, 'units');
  // Only the studio's own one-unit-per-layout rows are managed here. Bulk-created units
  // (ids starting with "u_") must survive an edit of the project in the studio.
  const existing = new Set(snap.filter(d => d.data().typeId && d.id === cleanId(d.data().typeId + '_unit')).map(d => d.id));
  const keep = new Set<string>();

  for (const r of rows) {
    const sale = r.extras.offers.find((o) => o.mode === 'sale' && (o.kind === 'resale' || o.kind === 'assignment'));
    if (!sale || !r.unitCode) continue;
    const body = buildResaleUnitBody(propertyId, ownerId, r, sale);
    const id = body.id;
    keep.add(id);
    const ref = doc(db, 'properties', propertyId, 'units', id);
    if (existing.has(id)) batch.set(ref, { ...body, updatedAt: serverTimestamp() }, { merge: true });
    else batch.set(ref, { ...body, status: 'available', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const id of existing) if (!keep.has(id)) batch.delete(doc(db, 'properties', propertyId, 'units', id));
}

export async function fetchPropertyStructure(propertyId: string): Promise<PropertyStructure> {
  await sdk();
  const id = cleanId(propertyId);
  try {
    const [phases, buildings, units] = await Promise.all([
      structureRows(id, 'phases'),
      structureRows(id, 'buildings'),
      structureRows(id, 'units'),
    ]);
    return {
      phases: phases.map((d) => d.data() as ProjectPhase).sort((a, b) => a.order - b.order),
      buildings: buildings.map((d) => d.data() as ProjectBuilding),
      units: units.map((d) => d.data() as PhysicalUnit),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${id}/structure`);
  }
}

const BULK_CHUNK = 400;

export interface BulkWriteResult {
  created: number;
  skipped: number;
}

/**
 * Writes bulk-generated physical units in chunks. Units whose id already exists are skipped,
 * so running the same import twice is safe and never overwrites a unit edited by hand.
 */
export async function writeBulkUnits(
  propertyId: string,
  ownerId: string,
  drafts: BulkUnitDraft[],
  onProgress?: (done: number, total: number) => void
): Promise<BulkWriteResult> {
  await sdk();
  const pid = cleanId(propertyId);
  const path = `properties/${pid}/units`;
  try {
    const snap = await structureRows(pid, 'units');
    const existing = new Set(snap.map((d) => d.id));
    const occupied = new Set(snap.map(row => unitAddressKey(row.data() as PhysicalUnit)));
    const fresh = drafts.filter((d) => {
      const key = unitAddressKey({propertyId:pid,buildingId:d.buildingId && cleanId(d.buildingId),unitCode:d.unitCode});
      if (existing.has(d.id) || occupied.has(key)) return false;
      occupied.add(key);
      existing.add(d.id);
      return true;
    });
    let done = 0;
    for (let i = 0; i < fresh.length; i += BULK_CHUNK) {
      const batch = writeBatch(db);
      const chunk = fresh.slice(i, i + BULK_CHUNK);
      stageUnitKeys(batch,pid,chunk.map(u=>({id:u.id,unitCode:u.unitCode,buildingId:u.buildingId && cleanId(u.buildingId)})),path=>doc(db,path));
      for (const u of chunk) {
        batch.set(doc(db, 'properties', pid, 'units', u.id), {
          id: u.id,
          propertyId: pid,
          ownerId,
          ...(u.typeId ? { typeId: cleanId(u.typeId) } : {}),
          ...(u.buildingId ? { buildingId: cleanId(u.buildingId) } : {}),
          ...(u.phaseId ? { phaseId: cleanId(u.phaseId) } : {}),
          unitCode: u.unitCode,
          floor: u.floor,
          name: u.name.slice(0, 120),
          bedrooms: u.bedrooms,
          bathrooms: u.bathrooms,
          areaSqm: u.areaSqm,
          ...(u.viewType ? { viewType: u.viewType } : {}),
          status: 'available',
          offers: u.offers,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      done += Math.min(BULK_CHUNK, fresh.length - i);
      onProgress?.(done, fresh.length);
    }
    return { created: fresh.length, skipped: drafts.length - fresh.length };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
