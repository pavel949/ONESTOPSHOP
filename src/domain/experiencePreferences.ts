import {destinationDay,destinationZone} from './destinationClock'
import {childTotal, type TourInfo} from './tourPrograms'

export function validExperienceDate(day:string,destination:string,now=new Date()){
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0,10)===day && day>=destinationDay(destination,now)
}

// An omitted departure remains a request for the operator to propose a time.
export function validDeparturePreference(day:string,time:string,destination:string,now=new Date()){
  if(!validExperienceDate(day,destination,now))return false
  if(!time)return true
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return false
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:destinationZone(destination),
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
  return day>destinationDay(destination,now)||time>clock
}

// The existing enquiry schema stores total guests; keep the breakdown in the
// operator message. No ages or other guest details go into shareable URLs.
export function scheduledParty(listing:{capacity:number;pricingUnit:string;priceAmount:number},
  people:number,children:number,rawAges:string,plan?:TourInfo){
  if(!Number.isInteger(people)||people<1||people>Math.min(100,listing.capacity)||
     !Number.isInteger(children)||children<0||children>=people)return
  const ages=rawAges.trim()?rawAges.trim().split(/[,;\s]+/):[]
  if(ages.length&&(ages.length!==children||ages.some(age=>!/^([0-9]|1[0-7])$/.test(age))))return
  const eligible=children>0&&ages.length===children&&plan?.maxAge!==undefined&&
    ages.every(age=>Number(age)<=plan.maxAge!)&&!plan.tickets
  const estimate=eligible?childTotal(listing,people,children,plan):undefined
  const adults=people-children
  const summary=[people+' guests',adults+' adults',children+' children',
    ages.length?'Ages: '+ages.join(', '):'',
    children?(estimate===undefined?'Family price to confirm':'Estimated family price: '+estimate+' USD, subject to confirmation'):''
  ].filter(Boolean).join(' · ')
  return {adults,children,estimate,summary}
}

// A price sent to the concierge is an estimate in the operator's source currency.
// Unknown child terms or a non-person unit must never be billed as adult tickets.
export function experienceEstimate(listing:{pricingUnit:string;priceAmount:number},people:number,
 children:number,familyTotal?:number){
 if(!Number.isInteger(people)||people<1||!Number.isInteger(children)||children<0||children>=people||
    !Number.isFinite(listing.priceAmount)||listing.priceAmount<=0)return
 if(listing.pricingUnit==='per_trip')return {unit:'group',usd:listing.priceAmount} as const
 if(listing.pricingUnit!=='per_person')return
 const total=children?familyTotal:Math.round(listing.priceAmount*100*people)/100
 if(total===undefined||!Number.isFinite(total)||total<=0)return
 return {unit:children?'family':'person',usd:total} as const
}

export function sameProgramTerms(shown:TourInfo|undefined,fresh:TourInfo,language:string,children:number){
 return (!language||fresh.languages.includes(language))&&
   (shown?.program??'')===fresh.program&&shown?.cancelHours===fresh.cancelHours&&
   !!shown?.departures===!!fresh.departures&&!!shown?.tickets===!!fresh.tickets&&
   (!children||(shown?.maxAge===fresh.maxAge&&shown?.childUsd===fresh.childUsd))
}

export function charterEstimate(route:string,routeThb:number,baseUsd:number,extras:string[]){
 const amount=route?routeThb:baseUsd
 if(!Number.isFinite(amount)||amount<=0)return
 return {amount,currency:route?'THB':'USD',extrasPending:extras.length>0}
}
