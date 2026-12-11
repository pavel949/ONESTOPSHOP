import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  type WriteBatch,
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

export {
  cleanLegal,
  unitExtrasFor,
  type BuildingDraft,
  type PhaseDraft,
  type PropertyStructureInput,
  type UnitExtras,
} from '../domain/propertyBodies';

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);

/** Writes phases and buildings; ids that vanished from the draft are deleted. */
export async function stageStructure(
  batch: WriteBatch,
  propertyId: string,
  ownerId: string,
  input: PropertyStructureInput
): Promise<void> {
  const [phaseSnap, buildingSnap] = await Promise.all([
    getDocs(query(collection(db, 'properties', propertyId, 'phases'), limit(40))),
    getDocs(query(collection(db, 'properties', propertyId, 'buildings'), limit(80))),
  ]);
  const existingPhases = new Set(phaseSnap.docs.map((d) => d.id));
  const existingBuildings = new Set(buildingSnap.docs.map((d) => d.id));

  const keepPhases = new Set<string>();
  input.phases.slice(0, 20).forEach((p, i) => {
    const body = buildPhaseBody(propertyId, ownerId, p, i);
    const id = body.id;
    keepPhases.add(id);
    const ref = doc(db, 'properties', propertyId, 'phases', id);
    if (existingPhases.has(id)) batch.set(ref, { ...body, updatedAt: serverTimestamp() }, { merge: true });
    else batch.set(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  for (const id of existingPhases) if (!keepPhases.has(id)) batch.delete(doc(db, 'properties', propertyId, 'phases', id));

  const keepBuildings = new Set<string>();
  input.buildings.slice(0, 40).forEach((b, i) => {
    const body = buildBuildingBody(propertyId, ownerId, b, i, keepPhases);
    const id = body.id;
    keepBuildings.add(id);
    const ref = doc(db, 'properties', propertyId, 'buildings', id);
    if (existingBuildings.has(id)) batch.set(ref, { ...body, updatedAt: serverTimestamp() }, { merge: true });
    else batch.set(ref, { ...body, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  });
  for (const id of existingBuildings) if (!keepBuildings.has(id)) batch.delete(doc(db, 'properties', propertyId, 'buildings', id));
}

/**
 * A resale listing is one physical apartment or villa, separate from the unit type it came from.
 * Written for every unit type that carries a resale offer and a unit code.
 */
export async function stageResaleUnits(
  batch: WriteBatch,
  propertyId: string,
  ownerId: string,
  rows: ResaleRow[]
): Promise<void> {
  const snap = await getDocs(query(collection(db, 'properties', propertyId, 'units'), limit(200)));
  const existing = new Set(snap.docs.map((d) => d.id));
  const keep = new Set<string>();

  for (const r of rows) {
    const sale = r.extras.offers.find((o) => o.mode === 'sale' && o.kind === 'resale');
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
  const id = cleanId(propertyId);
  try {
    const [phases, buildings, units] = await Promise.all([
      getDocs(query(collection(db, 'properties', id, 'phases'), limit(40))),
      getDocs(query(collection(db, 'properties', id, 'buildings'), limit(80))),
      getDocs(query(collection(db, 'properties', id, 'units'), limit(300))),
    ]);
    return {
      phases: phases.docs.map((d) => d.data() as ProjectPhase).sort((a, b) => a.order - b.order),
      buildings: buildings.docs.map((d) => d.data() as ProjectBuilding),
      units: units.docs.map((d) => d.data() as PhysicalUnit),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${id}/structure`);
  }
}
