import type { CalendarDateOverride } from '../types';

const DAY = 86400000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0,10);
function dateMs(value: string) {
  if (!/^\d{8}$/.test(value)) throw Error('date');
  const date = value.slice(0,4)+'-'+value.slice(4,6)+'-'+value.slice(6);
  const ms = Date.parse(date);
  if (!Number.isFinite(ms) || iso(ms) !== date) throw Error('date');
  return ms;
}

export type CalendarSource = 'Airbnb'|'Booking'|'Other';
export type CalendarBlock = Pick<CalendarDateOverride,'startDate'|'endDate'>;
export const maxCalendarBytes = 512 * 1024;

// Only all-day VEVENT snapshots. Never retain UIDs, URLs, descriptions or guest details.
export function readIcal(source: string, today: string): CalendarBlock[] {
  if (source.length > maxCalendarBytes) throw Error('size');
  const first = dateMs(today.replaceAll('-',''));
  const lines = source.replace(/^\uFEFF/,'').trim().replace(/\r?\n[ \t]/g,'').split(/\r?\n/);
  if (!lines.some(line=>line.toUpperCase()==='VERSION:2.0') || lines.shift()?.toUpperCase() !== 'BEGIN:VCALENDAR' || lines.pop()?.toUpperCase() !== 'END:VCALENDAR')
    throw Error('format');
  let event: {start?:number; end?:number; ignore?:boolean} | undefined;
  const ranges: {start:number; end:number}[] = [];
  for (const line of lines) {
    const colon = line.indexOf(':');
    if (colon < 1) throw Error('format');
    const tag = line.slice(0,colon).toUpperCase();
    const key = tag.split(';')[0];
    const value = line.slice(colon+1).toUpperCase();
    if (key === 'PRODID' && value.includes('//ONESTOPSHOP//')) throw Error('loop');
    if (key === 'METHOD' && value !== 'PUBLISH') throw Error('format');
    if (key === 'BEGIN') {
      if (event || value !== 'VEVENT') throw Error('format');
      event = {};
    } else if (key === 'END') {
      if (!event || value !== 'VEVENT') throw Error('format');
      if (!event.ignore) {
        const {start,end} = event;
        if (start == null || end == null || end <= start) throw Error('date');
        if (end > first) {
          if (end - first > 3 * 366 * DAY) throw Error('horizon');
          ranges.push({start:Math.max(first,start),end});
        }
      }
      event = undefined;
    } else if (event) {
      if (['RRULE','RDATE','EXDATE','EXRULE','RECURRENCE-ID','DURATION'].includes(key)) throw Error('recurring');
      if (key === 'DTSTART' || key === 'DTEND') {
        const field = key === 'DTSTART' ? 'start' : 'end';
        if (event[field] != null || (tag !== key && tag !== key+';VALUE=DATE')) throw Error('date');
        event[field] = dateMs(value);
      }
      if ((key === 'TRANSP' && value === 'TRANSPARENT') || (key === 'STATUS' && value === 'CANCELLED'))
        event.ignore = true;
    }
  }
  if (event) throw Error('format');
  const merged: typeof ranges = [];
  for (const row of ranges.sort((a,b)=>a.start-b.start)) {
    const prev = merged.at(-1);
    if (prev && row.start <= prev.end) prev.end = Math.max(prev.end,row.end);
    else merged.push(row);
  }
  // iCalendar checkout dates are exclusive. Studio overrides are inclusive.
  return merged.map(({start,end})=>({startDate:iso(start),endDate:iso(end-DAY)}));
}

export function replaceSnapshot(previous:CalendarDateOverride[], unitId:string, channel:CalendarSource,
  dates:CalendarBlock[], capacity:number) {
  if (!unitId || capacity !== 1) throw Error('capacity');
  const prefix = 'ical_'+channel+'_';
  const removed = previous.filter(o=>o.unitId===unitId && o.id.startsWith(prefix));
  const kept = previous.filter(o=>!removed.includes(o));
  if (kept.length + dates.length > 365) throw Error('limit');
  const imported = dates.map(({startDate,endDate})=>({
    id:prefix+unitId+'_'+startDate, unitId, startDate, endDate, blocked:true, label:'iCal · '+channel,
  }));
  return {removed, next:[...kept,...imported]};
}
