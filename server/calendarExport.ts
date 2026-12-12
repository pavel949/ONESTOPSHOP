import { isDemoDocument } from '../src/data/seedPaths';
import { FieldPath, type Firestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';

const clean = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0,80);
const compact = (value:string) => value.replaceAll('-','');
const next = (date:string) => new Date(Date.parse(date)+86400000).toISOString().slice(0,10);

// Only export public lock dates. No booking IDs, client details, prices or user-supplied event text.
export async function calendarExport(db:Firestore, id:string, property:boolean, unitId?:string) {
  const ref = db.collection(property ? 'properties':'stays').doc(id);
  if (isDemoDocument(ref.parent.id, id)) return null;
  const listing = await ref.get();
  if (listing.get('approvalStatus') !== 'approved') return null;
  let resource = clean(id);
  let capacity = 1;
  if (property) {
    if (!unitId) return null;
    const unit = await ref.collection('unitTypes').doc(unitId).get();
    if (!unit.exists) return null;
    capacity = unit.get('availableCount');
    if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 20 ||
        (unit.get('availabilityStatus') && unit.get('availabilityStatus') !== 'available')) return null;
    resource += '_' + clean(unitId).slice(0,30);
  }
  const today = new Date().toISOString().slice(0,10);
  const occupied = await Promise.all(Array.from({length:capacity},async (_,i)=>{
    const key = capacity===1 ? resource : resource+'_u'+(i+1);
    const locks = await db.collection('inventoryLocks').orderBy(FieldPath.documentId())
      .startAt(key+'__'+today).endAt(key+'__9999').select('slot','resourceId').get();
    const days = new Set<string>();
    for (const lock of locks.docs) {
      const date=lock.get('slot');
      if (lock.get('resourceId')!==key || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          lock.id!==key+'__'+date || new Date(date).toISOString().slice(0,10)!==date) throw Error('Invalid lock');
      days.add(date);
    }
    return days;
  }));
  const stamp = new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//OneStopShop//Inventory//EN','CALSCALE:GREGORIAN'];
  for(const date of occupied[0]) {
    if (!occupied.every(days=>days.has(date))) continue;
    const uid=createHash('sha256').update(JSON.stringify([id,unitId,date])).digest('hex').slice(0,40);
    lines.push('BEGIN:VEVENT','UID:'+uid+'@onestopabroad.local','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+compact(date),'DTEND;VALUE=DATE:'+compact(next(date)),
      'SUMMARY:Unavailable','TRANSP:OPAQUE','END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].join('\r\n');
}
