import {stayRange} from './realEstate';
import {addDaysToIso,findOverrideForDate} from '../utils/pricingCalendar';
import {unitScope} from './tariffs';
import type {CalendarDateOverride,PropertyRateCard} from '../types';

export function rentalProblem(start:string,count:number,mode:'days'|'months',unitId:string|undefined,
  unit:{availableCount?:number;availabilityStatus?:string;availableFrom?:string;minLeaseMonths?:number;minRentStayDays?:number}|undefined,
  calendar?:PropertyRateCard|CalendarDateOverride[],locked?:Set<string>) {
  // A rate card also tells which category the unit belongs to, so closing the category closes the unit.
  const overrides=Array.isArray(calendar)?calendar:calendar?.dateOverrides;
  const scope=Array.isArray(calendar)?unitId:unitScope(calendar,unitId);
  const range=stayRange(start,count,mode);
  if(!range||range.days>480||(mode==='days'&&count>180))return 'interval';
  if(unit && ((unit.availabilityStatus&&unit.availabilityStatus!=='available')||!Number.isSafeInteger(unit.availableCount)||Number(unit.availableCount)<1))return 'sold';
  if(unit?.availableFrom && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(unit.availableFrom) && unit.availableFrom>start)return 'early';
  if(range.days<(unit?.minRentStayDays??1)||(mode==='months'&&count<(unit?.minLeaseMonths??1)))return 'minimum';
  if(locked?.size||overrides?.length){
    for(let n=0;n<range.days;n++){
      const day=addDaysToIso(start,n);
      if(locked?.has(day)||findOverrideForDate(overrides,day,scope)?.blocked)return 'closed';
    }
  }
  return null;
}

// Half-open intervals. Adjacent reservations can share the same physical apartment.
export function fullDuring(range:{start:string;end:string},capacity:number,others:{start:string;end:string}[]){
  const events=new Map<string,number>();
  for(const row of others){
    const a=row.start>range.start?row.start:range.start;
    const b=row.end<range.end?row.end:range.end;
    if(a>=b)continue;
    events.set(a,(events.get(a)||0)+1);
    events.set(b,(events.get(b)||0)-1);
  }
  let used=0;
  return [...events.keys()].sort().some(day=>(used+=events.get(day)!)>=capacity);
}
