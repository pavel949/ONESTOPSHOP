import { requireValid,unitOfferIssues } from '../domain/inventoryContract';
import { stageUnitKeys } from './unitKeys';
import { unitAddressKey } from '../domain/unitRegistry';
import {
  collection,
  deleteField,
  doc,
  getDocsFromServer,
  documentId,
  orderBy,
  startAfter,
  type QueryDocumentSnapshot,
  limit,
  query,
  serverTimestamp,
  writeBatch,
  type DocumentReference,
  type SetOptions,
} from 'firebase/firestore';
import { db, OperationType, handleFirestoreError } from '../firebase';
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

/** Writes phases and buildings. Existing identities cannot be removed by a draft edit. */
export async function stageStructure(
  batch: StructureWriter,
  propertyId: string,
  ownerId: string,
  input: PropertyStructureInput,
  creating = false
): Promise<void> {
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
    if (keepPhases.has(id)) throw Error('Duplicate phase ID');
    keepPhases.add(id);
    const ref = doc(db, 'properties', propertyId, 'phases', id);
    if (existingPhases.has(id)) batch.set(ref, { ...body, updatedAt: serverTimestamp() }, { merge: true });
    else batch.set(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  for (const id of existingPhases) if (!keepPhases.has(id)) throw Error('Phase removal requires a verified rehoming migration: '+id);

  const keepBuildings = new Set<string>();
  input.buildings.forEach((b, i) => {
    const body = buildBuildingBody(propertyId, ownerId, b, i, keepPhases);
    const id = body.id;
    if (keepBuildings.has(id)) throw Error('Duplicate building ID');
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
  for (const id of existingBuildings) if (!keepBuildings.has(id)) throw Error('Building removal requires a verified rehoming migration: '+id);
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
  const snap = creating ? [] : await structureRows(propertyId, 'units');
  // Only the studio's own one-unit-per-layout rows are managed here. Bulk-created units
  // (ids starting with "u_") must survive an edit of the project in the studio.
  const existing = new Set(snap.filter(d => d.data().typeId && d.id === cleanId(d.data().typeId + '_unit')).map(d => d.id));
  const keep = new Set<string>();
  const occupied = new Map(snap.map(d=>[unitAddressKey(d.data() as PhysicalUnit),d.id]));
  const keys: {id:string;unitCode:string;buildingId?:string}[]=[];

  for (const r of rows) {
    const sale = r.extras.offers.find((o) => o.mode === 'sale' && (o.kind === 'resale' || o.kind === 'assignment'));
    if (!sale || !r.unitCode) continue;
    const body = buildResaleUnitBody(propertyId, ownerId, r, sale);
    const id = body.id;
    const key=unitAddressKey(body);
    const old=snap.find(d=>d.id===id);
    if (keep.has(id) || (occupied.has(key)&&occupied.get(key)!==id)) throw Error('Duplicate physical unit address');
    if(old && unitAddressKey(old.data() as PhysicalUnit)!==key) throw Error('Physical identity cannot be changed by studio edit');
    occupied.set(key,id); keys.push(body);
    keep.add(id);
    const ref = doc(db, 'properties', propertyId, 'units', id);
    if (existing.has(id)) batch.set(ref, { ...body, updatedAt: serverTimestamp() }, { merge: true });
    else batch.set(ref, { ...body, status: 'available', createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }
  for (const id of existing) if (!keep.has(id)) throw Error('Physical unit removal requires a verified inventory retirement: '+id);
  stageUnitKeys(batch,propertyId,keys);
}

export async function fetchPropertyStructure(propertyId: string): Promise<PropertyStructure> {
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
      stageUnitKeys(batch,pid,chunk.map(u=>({id:u.id,unitCode:u.unitCode,buildingId:u.buildingId && cleanId(u.buildingId)})));
      for (const u of chunk) {
        const mins=u.offers.flatMap(o=>o.mode==='rent'?[o.minStayDays]:[]);
        const minRentStayDays=mins.length?Math.min(...mins):undefined;
        requireValid(unitOfferIssues(u.offers,minRentStayDays,undefined,'physicalUnit'));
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
          offers: u.offers.map(o=>({...o,currency:'USD' as const})),
          ...(minRentStayDays===undefined?{}:{minRentStayDays}),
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
