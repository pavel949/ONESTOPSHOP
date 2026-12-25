import { isDemoDocument } from '../src/data/seedPaths';
import { FieldPath, type Firestore } from 'firebase-admin/firestore';
import { createHash } from 'node:crypto';
import type { CalendarDateOverride } from '../src/types';
import { unitScope } from '../src/domain/tariffs';
import { findOverrideForDate } from '../src/utils/pricingCalendar';

const clean = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0,80);
const compact = (value:string) => value.replaceAll('-','');
const next = (date:string) => new Date(Date.parse(date)+86400000).toISOString().slice(0,10);

export function unavailableDates(occupied: Set<string>[], today: string, overrides: CalendarDateOverride[] = [], scope?: string | string[]) {
  const dates = new Set([...occupied[0]].filter(date => occupied.every(days=>days.has(date))));
  const horizon = new Date(Date.parse(today) + 366 * 3 * 86400000).toISOString().slice(0,10);
  if (!Array.isArray(overrides) || overrides.length > 365) throw Error('Invalid calendar');
  for (const row of overrides) {
    if (!row.blocked || (row.unitId && ![scope].flat().includes(row.unitId)) || row.endDate < today) continue;
    if ([row.startDate,row.endDate].some(day=>!/^\d{4}-\d{2}-\d{2}$/.test(day)||new Date(day).toISOString().slice(0,10)!==day) ||
        row.endDate < row.startDate || row.endDate > horizon) throw Error('Unsupported block');
    for(let day=row.startDate<today?today:row.startDate;day<=row.endDate;day=next(day)){
      if (findOverrideForDate(overrides,day,scope)?.blocked) dates.add(day);
    }
  }
  return [...dates].sort();
}

// Only export unavailable dates. No booking IDs, client details, prices or user-supplied event text.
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
  for(const date of unavailableDates(occupied,today,listing.get('rateCard')?.dateOverrides,unitScope(listing.get('rateCard'),unitId))) {
    const uid=createHash('sha256').update(JSON.stringify([id,unitId,date])).digest('hex').slice(0,40);
    lines.push('BEGIN:VEVENT','UID:'+uid+'@onestopabroad.local','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+compact(date),'DTEND;VALUE=DATE:'+compact(next(date)),
      'SUMMARY:Unavailable','TRANSP:OPAQUE','END:VEVENT');
  }
  return [...lines,'END:VCALENDAR',''].join('\r\n');
}
