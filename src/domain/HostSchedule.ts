import type {BookingRecord, PropertyComplex, StayListing} from '../types';
import {stayRange} from './realEstate';
import {unitScope} from './tariffs';
import {addDaysToIso, findOverrideForDate, getCanonicalDayInfo} from '../utils/pricingCalendar';

export type HostProperty = PropertyComplex | StayListing;
export type HostEvent = 'arrival'|'departure'|'night';
export function confirmedStay(b:BookingRecord) {
  return ['active','escrow','completed'].includes(b.status)&&b.calendarDecision!=='unavailable';
}

// Never allow a property-wide click to hide unassigned legacy bookings.
export function unitKey(p:HostProperty|undefined,b:BookingRecord) {
  return b.unitId && p && 'unitSummaries' in p && p.unitSummaries?.some(u=>u.unitId===b.unitId)?b.unitId:'';
}

export function visitActions(b:BookingRecord,today:string) {
  const r=stayRange(b.checkInDate,b.durationMonths,b.durationUnit??'months');
  const eligible=!!r && !b.directOrderId && confirmedStay(b) && b.status!=='completed';
  return {
    visit:eligible&&!b.departedAt&&(!!b.arrivedAt||(today>=r!.start&&today<r!.end)),
    complete:eligible&&(!!b.departedAt||(!b.arrivedAt&&today>=r!.end)),
  };
}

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
    (b.verticalKey==='short_term_rental'||b.verticalKey==='long_term_rental'||(!b.verticalKey&&(ids.has(b.stayId)||b.stayId==='layantara-villa-resort'))))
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
    const buffer='rateCard' in p?Math.min(3,Math.max(0,Math.floor(p.rateCard?.prepBufferDays??0))):0;
    const groups=new Map<string,BookingRecord[]>();
    for(const unit of units)groups.set(unit.unitId,[]);
    for(const b of orders){
      const key=unitKey(p,b);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push(b);
    }
    if(!groups.size)groups.set('',[]);
    return [...groups].map(([id,records])=>{
      const unit=units.find(u=>u.unitId===id);
      const capacity=unit?.availableCount??(units.length?null:1);
      const baseRate=unit?unit.pricePerNight:units.length?0:'minPricePerNight' in p?p.minPricePerNight:p.pricePerNight
      const cells=days.map(day=>{
        const occupied=records.filter(b=>hostEvent(b,day,'night'));
        const held=occupied.filter(b=>b.status==='pending').length;
        // A buffer consumes inventory but is not a guest night or an arrival.
        const prep=buffer ? records.filter(b=>{
          if(!['active','pending','escrow'].includes(b.status)||occupied.includes(b))return false;
          const r=stayRange(b.checkInDate,b.durationMonths,b.durationUnit??'months');
          return r&&addDaysToIso(r.start,-buffer)<=day&&day<addDaysToIso(r.end,buffer);
        }).length:0;
        const closed=capacity===0 || (capacity!==null&&!occupied.length&&prep>=capacity) || !!findOverrideForDate(overrides,day,unitScope('rateCard' in p?p.rateCard:undefined,id||undefined))?.blocked ||
          (!!unit?.availableFrom && /^\d{4}-\d{2}-\d{2}$/.test(unit.availableFrom) && day<unit.availableFrom);
        const conflict=occupied.length>0&&(closed||capacity===null||occupied.length>capacity);
        // Never use the calculator's sample fallback for an unpriced listing.
        const quote=!closed&&Number.isFinite(baseRate)&&baseRate>=1&&(!('dealModes' in p)||p.dealModes?.includes('rent_short'))
          ?getCanonicalDayInfo(day,{baseNightlyRate:baseRate,rateCard:'rateCard' in p?p.rateCard:undefined,unitId:id||undefined})
          :undefined
        const rate=quote&&quote.status!=='blocked'?{value:quote.priceThb??quote.priceUsd,currency:quote.priceThb!=null?'THB':'USD'}:undefined
        return {day,...(rate?{rate}:{}),total:occupied.length,held,closed,conflict,...(prep?{prep}:{})};
      });
      return {property:p.id,title:p.title,id,unit:unit?.name,capacity,cells};
    });
  });
  return {days,rows};
}
