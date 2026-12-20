import type { WriteBatch } from 'firebase/firestore';
import { loadedFirebase } from '../firebaseLazy';
import { unitAddressKey } from '../domain/unitRegistry';

// Up to 16 additional writes per 400-unit batch. Never split a unit, its index
// entry and its import receipt into separate commits. Rules reject changed keys.
export function unitKeyRef(propertyId: string, key: string) {
  // Called only while staging a batch, so the SDK is already loaded.
  const { fs: { doc }, db } = loadedFirebase();
  return doc(db, 'properties', propertyId, 'unitKeys', key.slice(-1));
}

export function stageUnitKeys(
  batch: WriteBatch,
  propertyId: string,
  entries: {
    id: string;
    unitCode: string;
    buildingId?: string;
  }[],
) {
  const shards = new Map<string, Record<string, string>>();
  for (const entry of entries) {
    const key = unitAddressKey({ ...entry, propertyId });
    const bucket = key.slice(-1);
    const add = shards.get(bucket) ?? {};
    if (add[key] && add[key] !== entry.id)
      throw Error('duplicate_unit_address');
    add[key] = entry.id;
    shards.set(bucket, add);
  }
  for (const [bucket, add] of shards)
    batch.set(unitKeyRef(propertyId, bucket), add, { merge: true });
}
