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

// All selected villas must still be covered by the same calendar response.
// Never show a smaller subtotal for only the remaining villas of a group.
export function selectionStillQuoted(selected:VillaOption[], result:{minimum:number;options:VillaOption[]}, nights:number) {
 return nights>=result.minimum && selected.every(s=>result.options.some(o=>
   s.code===o.code && s.total===o.total && s.fit===o.fit))
}

export type ResortEnquiry={
 checkInDate:string; checkOutDate:string; guests?:number; unitName?:string; detail:string
}

// A manual availability enquiry is a request, not a calendar quote. Retain the
// requested villa even when a refresh fails, without forwarding the stale rate.
export function resortEnquiry(from:string,until:string,adults:number,children:number,beds:number,
  requested:string[],t:(ru:string,en:string)=>string):ResortEnquiry|undefined {
 const guests=adults+children
 if(!from || !until || !(Date.parse(until)>Date.parse(from)) ||
    !Number.isInteger(adults)||!Number.isInteger(children)||adults<1||children<0||guests>500)return
 const names=[...new Set(requested.filter(code=>codes.has(code)))].join(', ')
 const detail=[
   from+' → '+until,
   t('Взрослые','Adults')+' · '+adults,
   t('Дети','Children')+' · '+children,
   beds && t('Спальни','Bedrooms')+' · '+beds,
   names && t('Виллы','Villas')+' · '+names,
   t('Уточнить наличие и цену','Check availability and price'),
 ].filter(Boolean).join(' · ')
 // The shared enquiry schema accepts up to 100 guests and 140 characters.
 // Keep the complete group in the message rather than truncating it.
 return {checkInDate:from,checkOutDate:until,detail,
   ...(guests<=100?{guests}:{}),...(names&&names.length<=140?{unitName:names}:{})}
}
