import categories from '../src/data/layantara.json'
import {partyFit,type parseCapacity} from '../src/domain/resortCapacity'
import {availability,iso,serial,type Inventory,type Rate} from './layantaraModel'
import type {Markup} from '../src/domain/layantaraTerms'

// Single inventory snapshot per search. Offer a nearby stay only when both the
// party fit and every night of the price are known. Never substitute dates.
export function nearestStay(inv:Inventory,rates:Rate[],policy:ReturnType<typeof parseCapacity>,
  from:string,until:string,adults:number,children:number,beds:number,today:string,
  current:ReturnType<typeof availability>,markup:Markup){
 const start=serial(from),end=serial(until),earliest=Math.max(inv.start,serial(today))
 if(end-start>=30||!policy.length||![0,2,3].includes(beds))return null
 const eligible=new Set(categories.filter(c=>!beds||c.bedrooms===beds).flatMap(c=>c.units))
 const fit=(o:{code:string,total:number|null},arrival:string,departure:string)=>
   eligible.has(o.code)&&o.total!==null&&o.total>0&&partyFit(policy,[o.code],arrival,departure,adults,children)==='fits'
 if(current.options.some(o=>fit(o,from,until)))return null
 for(let gap=1;gap<=7;gap++){
   for(const delta of [gap,-gap]){
     if(start+delta<earliest||end+delta>inv.end)continue
     const arrival=iso(start+delta),departure=iso(end+delta)
     const match=availability(inv,rates,arrival,departure,markup).options
       .filter(o=>fit(o,arrival,departure)).sort((a,b)=>a.total!-b.total!)[0]
     if(match)return {from:arrival,until:departure,code:match.code,total:match.total}
   }
 }
 return null
}
