import {createHash} from 'node:crypto'
import {iso,minimumStay,settlement,serial,type Inventory,type Rate} from './layantaraModel'
import type {Markup} from '../src/domain/layantaraTerms'

// The offer's own RES number already occupies the villas. Other bookings,
// closures, identity and capacity are checked separately by resortStep.
// Ignore occupancy ONLY for this price + minimum-stay calculation.
export function reviewPrice(inventory:Inventory,rates:Rate[],units:string[],from:string,until:string,markup:Markup){
 const nights=serial(until)-serial(from)
 if(!units.length||nights<=0||serial(from)<inventory.start||serial(until)>inventory.end||
   units.some(code=>!inventory.active.has(code)||nights<(inventory.arrivalMinimum?.(code,from)??1)))
   throw Error('Invalid offer dates')
 const minimum=minimumStay(Array.from({length:nights},(_,i)=>serial(from)+i))
 if(nights<minimum)throw Error('Minimum stay changed')
 return settlement(rates,units,from,until,markup)
}

type Quote=ReturnType<typeof settlement>
export function sameQuote(a:Quote,b:Quote){
 return a===null||b===null?a===b:!!a&&!!b&&a.netSatang===b.netSatang&&a.grossSatang===b.grossSatang&&
   a.commissionSatang===b.commissionSatang&&a.currency===b.currency&&a.markupPercent===b.markupPercent
}

// Explicit rebooking is bound to the latest terminal request. Retries from
// any tab resolve to the current open request, never resurrect a closed one.
export function nextRequest(currentId:string,state:string,closed:boolean,repeatOf:unknown){
 if(state==='cancelled'||state==='declined'){
   if(!closed)throw Error('Inconsistent request state')
   if(repeatOf!==currentId)return {kind:'closed',id:currentId} as const
   return {kind:'create',id:'enq_'+createHash('sha256').update('rebook:'+currentId).digest('hex').slice(0,40)} as const
 }
 if(closed||!['requested','working','review','offered','accepted','payment','confirmed','cancelling'].includes(state))
   throw Error('Inconsistent request state')
 return {kind:'existing',id:currentId} as const
}

// Match the public nightly schedule. The most restrictive occupied night
// determines prepayment. Long stays require an explicit operator quote.
export function offerDeposit(from:string,until:string,gross:number,longDeposit?:number){
 const first=serial(from),length=serial(until)-first
 if(length<1||!Number.isSafeInteger(gross)||gross<=0)throw Error('Invalid quote')
 if(length>=30){
   if(!Number.isSafeInteger(longDeposit)||!longDeposit||longDeposit<1||longDeposit>gross)throw Error('Missing agreed deposit')
   return longDeposit
 }
 for(let i=0;i<length;i++){
   const md=iso(first+i).slice(5)
   if(md>='12-17'||md<='01-10')return gross
 }
 return Math.ceil(gross/2)
}
