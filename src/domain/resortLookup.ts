import villas from '../data/layantara.json'
import type {VillaOption} from './resortDraft'

const codes = new Set(villas.flatMap(v=>v.units))
export function validLookup(value:unknown):value is {minimum:number;options:VillaOption[]}{
 const v=value as {minimum:number; options:VillaOption[]}|null
 if(!v||!Number.isSafeInteger(v.minimum)||v.minimum<1||!Array.isArray(v.options)||v.options.length>codes.size)return false
 const seen=new Set<string>()
 for(const row of v.options){
   if(!row||!codes.has(row.code)||seen.has(row.code)||
     !(row.total===null||Number.isSafeInteger(row.total)&&row.total>0)||
     !(row.fit===undefined||['review','fits','exceeds'].includes(row.fit)))return false
   seen.add(row.code)
 }
 return true
}
export const lookupLifetime=75000
export function freshLookup(timestamp:number,now=Date.now()){
 return timestamp>0&&now>=timestamp&&now-timestamp<lookupLifetime
}
