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
