import type {CalendarDateOverride} from '../types';
import {addDaysToIso,diffDaysIso} from '../utils/pricingCalendar';
import {stayRange} from './realEstate';

/** The editor collects a checkout day, while Firestore stores the last affected night. */
export function batchNightRates(current:CalendarDateOverride[], units:string[], start:string, checkout:string, price:number, batchId:string) {
  const days=diffDaysIso(start,checkout);
  if(!units.length || units.some(id=>!id) || new Set(units).size!==units.length ||
     !Number.isSafeInteger(price) || price<1 || price>1_000_000 ||
     days<1 || days>180 || stayRange(start,days,'days')?.end!==checkout) return 'invalid';
  if(current.length+units.length>30) return 'limit';
  if(current.some(row=>(!row.unitId || units.includes(row.unitId)) && row.startDate<checkout && row.endDate>=start)) return 'overlap';
  const next=units.map((unitId,i)=>({
    id:batchId+'_'+i, startDate:start, endDate:addDaysToIso(checkout,-1), unitId, nightlyRate:price
  }));
  return current.concat(next);
}
