import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { isDemoDocument } from '../src/data/seedPaths';

const day = 86400000;
const sources = ['serviceProviders', 'catalogOfferings', 'charters'];

function parseDate(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms : NaN;
}

/** Inclusive closure range. Never replace a booking or a different listing's closure. */
export async function setSupplierAvailability(db: Firestore, uid: string, body: unknown) {
  if (!body || typeof body !== 'object') return 400;
  const { source, resourceId, from, through, blocked, quota } = body as Record<string, unknown>;
  const start = parseDate(from);
  const end = parseDate(through);
  const today = Math.floor(Date.now() / day) * day;
  if (typeof source !== 'string' || !sources.includes(source) ||
      typeof resourceId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(resourceId) ||
      (quota===undefined?typeof blocked!=='boolean':
        blocked!==undefined||source!=='catalogOfferings'||(quota!==null&&(!Number.isSafeInteger(quota)||Number(quota)<0))) || isDemoDocument(source, resourceId) ||
      !(today <= start && start <= end && end <= today + 730 * day && end - start < 90 * day)) return 400;
  const dates: string[] = [];
  for (let t = start; t <= end; t += day) dates.push(new Date(t).toISOString().slice(0, 10));
  const refs = dates.map(slot => db.collection('inventoryLocks').doc(resourceId + '__' + slot));
  return db.runTransaction(async tx => {
    const item = (await tx.get(db.collection(source).doc(resourceId))).data();
    if (!uid || item?.ownerId !== uid || item.approvalStatus !== 'approved' ||
        item.managedByInHouseTeam === true || (item.id && item.id !== resourceId)) return 403;
    if(quota!==undefined){
      if(item.pricingUnit!=='per_person'||!Number.isSafeInteger(item.capacity)||
        (quota!==null&&Number(quota)>item.capacity))return 400;
      for(const date of dates){
        const ref=db.collection('supplierDailySeats').doc(resourceId+'__'+date);
        if(quota===null)tx.delete(ref);
        else tx.set(ref,{quota,ownerId:uid,updatedAt:FieldValue.serverTimestamp()});
      }
      return 200;
    }
    if (blocked && source !== 'charters') {
      const hourly = await tx.getAll(...dates.map(date => db.collection('slotDays').doc(source + '_' + resourceId + '__' + date)));
      if (hourly.some(d => d.exists)) return 409;
    }
    const locks = await tx.getAll(...refs);
    for (const lock of locks) {
      const row = lock.data();
      if (row && (row.direct !== true || row.supplierBlock !== true || row.source !== source ||
          row.resourceId !== resourceId || row.bookingId != null)) return 409;
    }
    locks.forEach(lock => {
      if (blocked && !lock.exists) tx.create(lock.ref, {
        resourceId, slot: lock.id.slice(-10), source, direct: true,
        supplierBlock: true, createdAt: FieldValue.serverTimestamp(),
      });
      if (!blocked && lock.exists) tx.delete(lock.ref);
    });
    return 200;
  });
}
