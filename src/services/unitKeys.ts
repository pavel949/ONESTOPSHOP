import type { DocumentReference, WriteBatch } from 'firebase/firestore';
import { unitAddressKey } from '../domain/unitRegistry';

// Up to 16 additional writes per 400-unit batch. Never split a unit, its index
// entry and its import receipt into separate commits. Rules reject changed keys.
// No SDK import: callers already hold Firestore and turn the path into a reference.
export function unitKeyPath(propertyId: string, key: string): string {
  return ['properties', propertyId, 'unitKeys', key.slice(-1)].join('/');
}

export function stageUnitKeys(
  batch: WriteBatch,
  propertyId: string,
  entries: {
    id: string;
    unitCode: string;
    buildingId?: string;
  }[],
  ref: (path: string) => DocumentReference,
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
    batch.set(ref(unitKeyPath(propertyId, bucket)), add, { merge: true });
}
