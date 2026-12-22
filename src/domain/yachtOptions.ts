export type YachtTerms={extras?:string[];rates?:Record<string,number>;routes:string[];crew:boolean;fuel:boolean;conditions:string}
export type YachtFilters={marina:string;route:string;crew:boolean;fuel:boolean}
export const anyBoat:YachtFilters={marina:'',route:'',crew:false,fuel:false}
export function yachtMatches(area:string,terms:YachtTerms|undefined,f:YachtFilters){
 return (!f.marina||area===f.marina)&&(!f.route||!!terms?.routes.includes(f.route))&&(!f.crew||!!terms?.crew)&&(!f.fuel||!!terms?.fuel)
}
export function guestCount(count:number,capacity:number){
 if(!Number.isInteger(count)||count<1||count>100||!Number.isInteger(capacity)||capacity<count)throw Error('Invalid passenger count')
 return count
}
export function parseTerms(data:any):YachtTerms|undefined{
 if(!data||!Array.isArray(data.routes)||data.routes.length>30||!data.routes.every((x:any)=>typeof x==='string'&&x.trim()&&x.length<=100)||typeof data.conditions!=='string'||data.conditions.length>600)return
 const extras:unknown=data.extras??[]
 if(!Array.isArray(extras)||extras.length>12||extras.some(x=>typeof x!=='string'||!x.trim()||x.trim().length>50||/[|\r\n]/.test(x)))return
 const names=extras.map(x=>x.trim())
 if(new Set(names.map(x=>x.toLowerCase())).size!==names.length)return
 const rates:Record<string,number>=Object.create(null)
 const routes:string[]=[]
 for(const raw of data.routes){
   const parts=raw.split('|').map((v:string)=>v.trim())
   const name=parts[0]
   if(!name||parts.length>2||['__proto__','constructor','prototype'].includes(name))return
   // Number() alone would silently publish hexadecimal and exponent notation as baht.
   if(parts.length===2&&!/^\d+$/.test(parts[1]))return
   const stored=Object.prototype.hasOwnProperty.call(data.rates??{},name)?data.rates[name]:undefined
   const price=parts.length===2?Number(parts[1]):stored
   if(stored!==undefined&&price!==stored)return
   if(price!==undefined&&(!Number.isSafeInteger(price)||price<1||price>100000000))return
   if(routes.includes(name)&&rates[name]!==price)return
   if(price)rates[name]=price
   if(!routes.includes(name))routes.push(name)
 }
 return {...(names.length?{extras:names}:{}),rates,routes,crew:data.crew===true,fuel:data.fuel===true,conditions:data.conditions}
}

import { getThbPerUsd, isValidThbPerUsd } from './seasonRules'
export type RouteQuote={name:string;quotedThb:number}
export function routeUsd(quote:RouteQuote,rate:number=getThbPerUsd()){
 const fx=isValidThbPerUsd(rate)?rate:getThbPerUsd()
 if(!Number.isSafeInteger(quote.quotedThb)||quote.quotedThb<=0)return 0
 return Math.round(quote.quotedThb/fx)
}
// New whole-USD checkout is safe only when the active session rate reproduces
// the listed THB total without rounding.
export function exactRouteUsd(quote:RouteQuote,rate:unknown=getThbPerUsd()){
 if(!isValidThbPerUsd(rate))return 0
 const usd=routeUsd(quote,rate)
 return usd>0&&Math.round(usd*rate*100)===Math.round(quote.quotedThb*100)?usd:0
}
export function validateRoute(terms:YachtTerms|undefined,quote:RouteQuote,days:number,rate:number=getThbPerUsd()){
 if(!Number.isInteger(days)||days<1||days>60||!terms?.routes.includes(quote.name))return 0
 const daily=terms.rates?.[quote.name]
 return daily&&daily*days===quote.quotedThb?routeUsd(quote,rate):0
}

// Never substitute a base rate for a named itinerary without an approved price.
export function routeSelection(terms:YachtTerms|undefined,name:string,days:number,extras:string[]=[],rate:number=getThbPerUsd()){
 if(!Number.isSafeInteger(days)||days<1||days>60)return 'invalid'
 if(extras.some(x=>!terms?.extras?.includes(x))||new Set(extras).size!==extras.length)return 'withdrawn'
 if(!name)return extras.length?'request':'base'
 if(!terms?.routes.includes(name))return 'withdrawn'
 const daily=terms.rates?.[name]
 if(extras.length||!daily||!Number.isSafeInteger(daily)||daily<1||!exactRouteUsd({name,quotedThb:daily*days},rate))return 'request'
 return 'priced'
}
