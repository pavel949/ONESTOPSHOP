import {stayRange} from './realEstate';
import {charterGrossUsd} from './checkoutPrice';

export function vehiclePeriod(start:string, today:string, count:number, unit:'days'|'months', fleet?:{pricePerDay:number;pricePerWeek:number}) {
  if(start<today || count>(unit==='months'?12:60) || (fleet && unit!=='days')) return null;
  const range=stayRange(start,count,unit);
  if(!range || range.end<=start) return null;
  const gross=fleet?charterGrossUsd(fleet,count):undefined;
  if(fleet && !gross) return null;
  return {...range,gross};
}

// Only a supplier can authorize a late return. Never invent a grace period,
// an hourly fee or an extra paid day for a date-priced vehicle.
export function vehicleTiming(period: ReturnType<typeof vehiclePeriod>, pickup:string, dropoff:string) {
  if (!period || (!pickup && !dropoff)) return null;
  const clock=/^([01]\d|2[0-3]):[0-5]\d$/;
  if (!clock.test(pickup) || !clock.test(dropoff)) return {status:'incomplete'} as const;
  return {
    status: dropoff>pickup?'quote':'within',
    pickupLocal:period.start+'T'+pickup,
    returnLocal:period.end+'T'+dropoff,
  } as const;
}

// Editable requests own their schedule. Do not copy dates, times or provisional fees
// into free text where they would survive later edits to the structured fields.
export function vehicleRequestDraft(
  schedule: {pickupLocal:string;returnLocal:string},
  pickup:string, drop:string, notes:string,
){
  const [date,start]=schedule.pickupLocal.split('T')
  const [returnDate,end]=schedule.returnLocal.split('T')
  return {date,answers:{start,end,returnDate,pickup:pickup.trim(),drop:drop.trim()},notes:notes.trim()}
}

// The return date is excluded. Each pair is a half-open range of inventory lock document IDs.
export type VehicleWindow={resource:string;from:string;until:string}
export function vehicleWindows(rows:{resource:string;period:{start:string;end:string}}[]):VehicleWindow[]{
 const windows=new Map<string,VehicleWindow>()
 for(const {resource,period} of rows){
  const from=resource+'__'+period.start,until=resource+'__'+period.end
  if(from>=until||!resource)throw Error('Invalid vehicle availability window')
  if(!windows.has(from)||windows.get(from)!.until<until)windows.set(from,{resource,from,until})
 }
 return Array.from(windows.values()).sort((a,b)=>a.from.localeCompare(b.from))
}

export function busyVehicles(windows:VehicleWindow[],documentIds:string[]){
 const busy=new Set<string>()
 for(const id of documentIds){
  const resource=id.slice(0,-12)
  if(windows.some(w=>w.resource===resource&&id>=w.from&&id<w.until))busy.add(resource)
 }
 return busy
}
