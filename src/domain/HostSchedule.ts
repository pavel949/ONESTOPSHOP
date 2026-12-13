import type {BookingRecord, PropertyComplex, StayListing} from '../types';
import {stayRange} from './realEstate';
import {addDaysToIso, findOverrideForDate} from '../utils/pricingCalendar';

export type HostProperty = PropertyComplex | StayListing;
export type HostEvent = 'arrival'|'departure'|'night';
export function hostEvent(b: BookingRecord, day:string, event:HostEvent) {
  const range = stayRange(b.checkInDate,b.durationMonths,b.durationUnit??'months');
  if (!range || b.status==='cancelled' || b.calendarDecision==='unavailable') return false;
  if (event==='arrival') return range.start===day;
  if (event==='departure') return range.end===day;
  return day>=range.start && day<range.end;
}

export function hostBookings(bookings:BookingRecord[],properties:HostProperty[],destination:string,admin:boolean,uid?:string|null) {
  const ids=new Set(properties.map(p=>p.id));
  return bookings.filter(b=>b.destinationId===destination && (admin||Boolean(uid&&b.stayOwnerId===uid)) &&
    (b.verticalKey==='short_term_rental'||b.verticalKey==='long_term_rental'||(!b.verticalKey&&ids.has(b.stayId))))
    .sort((a,b)=>(a.checkInDate||'').localeCompare(b.checkInDate||''));
}

export function hostWeek(properties:HostProperty[],bookings:BookingRecord[],start:string) {
  const days=Array.from({length:7},(_,i)=>addDaysToIso(start,i));
  const byProperty = new Map<string,BookingRecord[]>();
  for (const b of bookings) {
    if(b.status==='cancelled'||b.calendarDecision==='unavailable')continue;
    if(!byProperty.has(b.stayId))byProperty.set(b.stayId,[]);
    byProperty.get(b.stayId)!.push(b);
  }
  const rows=properties.flatMap(p=>{
    const orders=byProperty.get(p.id)??[];
    const units='unitSummaries' in p?p.unitSummaries??[]:[];
    const overrides='rateCard' in p?p.rateCard?.dateOverrides:undefined;
    const groups=new Map<string,BookingRecord[]>();
    for(const unit of units)groups.set(unit.unitId,[]);
    for(const b of orders){
      const key=b.unitId&&groups.has(b.unitId)?b.unitId:'';
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push(b);
    }
    if(!groups.size)groups.set('',[]);
    return [...groups].map(([id,records])=>{
      const unit=units.find(u=>u.unitId===id);
      const capacity=unit?.availableCount??(units.length?null:1);
      const cells=days.map(day=>{
        const occupied=records.filter(b=>hostEvent(b,day,'night'));
        const held=occupied.filter(b=>b.status==='pending').length;
        const closed=!!findOverrideForDate(overrides,day,id||undefined)?.blocked ||
          (!!unit?.availableFrom && /^\d{4}-\d{2}-\d{2}$/.test(unit.availableFrom) && day<unit.availableFrom);
        const conflict=occupied.length>0&&(closed||capacity===null||occupied.length>capacity);
        return {day,total:occupied.length,held,closed,conflict};
      });
      return {property:p.id,title:p.title,id,unit:unit?.name,capacity,cells};
    });
  });
  return {days,rows};
}
