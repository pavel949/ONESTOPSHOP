import {
  collection,
  doc,
  getDocsFromServer,
  getDocFromServer,
  runTransaction,
  serverTimestamp,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import {
  canonicalUnitCode,
  unitAddressKey,
  sameUnit,
} from '../domain/unitRegistry';
import type { PhysicalUnit } from '../types';

type RecordUnit = PhysicalUnit & {
  updatedAt: Timestamp;
  physicalUnitId?: string;
  approvalStatus?: string;
};
export type Candidate = {
  listing: RecordUnit;
  unit?: RecordUnit;
  problem: string;
};
function conflict(l: RecordUnit, u: RecordUnit) {
  if (!sameUnit(l, u) || l.status !== 'available' || u.status !== 'available')
    return 'Проверьте адрес и доступность';
  for (const k of ['phaseId', 'floor', 'bedrooms', 'bathrooms'] as const)
    if (l[k] != null && u[k] != null && l[k] !== u[k])
      return 'Характеристики расходятся';
  if (
    l.areaSqm != null &&
    u.areaSqm != null &&
    Math.abs(l.areaSqm - u.areaSqm) > 0.5
  )
    return 'Расходится площадь';
  return '';
}
export function reviewUnits(
  listings: RecordUnit[],
  units: RecordUnit[],
): Candidate[] {
  const index = new Map<string, RecordUnit[]>();
  const byId = new Map(units.map((u) => [u.id, u]));
  const unsafeAddresses = new Set<string>();
  for (const u of units) {
    const key = unitAddressKey(u);
    const bucket = index.get(key) ?? [];
    bucket.push(u);
    index.set(key, bucket);
  }
  const rows: Candidate[] = [];
  for (const listing of listings) {
    if (listing.approvalStatus !== 'approved' || !listing.physicalUnitId)
      continue;
    const target = byId.get(listing.physicalUnitId);
    const key = unitAddressKey(listing);
    const problem = !target
      ? 'Квартира отсутствует в реестре'
      : !sameUnit(listing, target)
        ? 'Адрес не совпадает с реестром'
        : index.get(key)?.length !== 1
          ? 'Несколько квартир по одному адресу'
          : conflict(listing, target);
    if (problem) {
      unsafeAddresses.add(key);
      if (target) unsafeAddresses.add(unitAddressKey(target));
      rows.push({
        listing,
        problem: 'Связь с квартирой ' + listing.physicalUnitId + '. ' + problem,
      });
    }
  }
  for (const listing of listings) {
    if (listing.approvalStatus !== 'approved' || listing.physicalUnitId)
      continue;
    const matches = index.get(unitAddressKey(listing)) || [];
    const problem = !canonicalUnitCode(listing.unitCode)
      ? 'Проверьте номер'
      : unsafeAddresses.has(unitAddressKey(listing))
        ? 'Сначала проверьте существующие связи'
        : matches.length === 0
          ? 'Нет квартиры по этому адресу'
          : matches.length > 1
            ? 'Несколько квартир по одному адресу'
            : conflict(listing, matches[0]);
    rows.push({ listing, problem, unit: problem ? undefined : matches[0] });
  }
  return rows;
}
export async function scanUnits(db: Firestore, region: string, id: string) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw Error('id');
  const project = doc(db, 'properties', id);
  const p = await getDocFromServer(project);
  if (p.data()?.destinationId !== region) throw Error('region');
  async function read(path: string) {
    const snap = await getDocsFromServer(collection(project, path));
    return snap.docs.map((d) => {
      const u = d.data() as RecordUnit;
      if (
        d.id !== u.id ||
        u.propertyId !== id ||
        !u.updatedAt ||
        d.metadata.hasPendingWrites
      )
        throw Error('record');
      return u;
    });
  }
  const [listings, units] = await Promise.all([
    read('listings'),
    read('units'),
  ]);
  return reviewUnits(listings, units);
}
export async function linkUnit(db: Firestore, region: string, c: Candidate) {
  const { listing: l, unit: u } = c;
  if (!u || c.problem || !canonicalUnitCode(l.unitCode) || conflict(l, u))
    throw Error('invalid');
  const key = unitAddressKey(l);
  const root = doc(db, 'properties', l.propertyId);
  const listing = doc(root, 'listings', l.id),
    unit = doc(root, 'units', u.id),
    index = doc(root, 'unitKeys', key.slice(-1));
  await runTransaction(db, async (tx) => {
    const [p, a, b, i] = await Promise.all([
      tx.get(root),
      tx.get(listing),
      tx.get(unit),
      tx.get(index),
    ]);
    const left = a.data() as RecordUnit,
      right = b.data() as RecordUnit;
    if (
      p.data()?.destinationId !== region ||
      !left ||
      !right ||
      left.id !== l.id ||
      right.id !== u.id ||
      !sameUnit(left, l) ||
      !sameUnit(right, u) ||
      left.approvalStatus !== 'approved' ||
      left.physicalUnitId ||
      !left.updatedAt?.isEqual(l.updatedAt) ||
      !right.updatedAt?.isEqual(u.updatedAt) ||
      conflict(left, right) ||
      (i.get(key) && i.get(key) !== u.id)
    )
      throw Error('stale');
    if (!i.get(key)) tx.set(index, { [key]: u.id }, { merge: true });
    tx.update(listing, { physicalUnitId: u.id, updatedAt: serverTimestamp() });
  });
}
