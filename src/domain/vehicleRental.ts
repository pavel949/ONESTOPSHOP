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
