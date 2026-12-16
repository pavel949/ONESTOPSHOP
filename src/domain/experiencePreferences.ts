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
