import type {CatalogOffering} from '../types'

export type TourInfo={tickets?:string[];departures?:string[];program:string;languages:string[];cancelHours?:number;childUsd?:number;maxAge?:number}
export type TourMap=Record<string,TourInfo>

export function tourInfo(value:unknown):TourInfo{
 const v=value as Partial<TourInfo>|null
 return {
  ...(v?.tickets!==undefined?{tickets:parseTickets(v.tickets,parseDepartures(v.departures))?v.tickets:[]}:{}),
  ...(v?.tickets!==undefined||v?.departures!==undefined?{departures:parseDepartures(v.departures)??[]}:{}),
  ...(typeof v?.childUsd==='number'&&Number.isSafeInteger(v.childUsd)&&v.childUsd>=0&&v.childUsd<=100000&&typeof v.maxAge==='number'&&Number.isInteger(v.maxAge)&&v.maxAge>=1&&v.maxAge<18?{childUsd:v.childUsd,maxAge:v.maxAge}:{}),
  program:typeof v?.program==='string'?v.program.trim().slice(0,80):'',
  languages:Array.isArray(v?.languages)?Array.from(new Set(v.languages.filter(x=>typeof x==='string').map(x=>x.trim().toUpperCase()).filter(x=>/^[A-Z]{2}$/.test(x)))).slice(0,12):[],
  ...(typeof v?.cancelHours==='number'&&Number.isInteger(v.cancelHours)&&v.cancelHours>0&&v.cancelHours<=720?{cancelHours:v.cancelHours}:{})
 }
}
export function tourTotal(o:CatalogOffering,people:number){
 if(!Number.isInteger(people)||people<1||people>o.capacity||!(o.priceAmount>0)||!Number.isFinite(o.priceAmount))return
 if(o.pricingUnit==='per_trip')return o.priceAmount
 if(o.pricingUnit==='per_person'&&people<=60)return Math.round(o.priceAmount*people*100)/100
}
export function variants(o:CatalogOffering,items:CatalogOffering[],info:TourMap){
 const code=info[o.id]?.program
 return !code?[]:items.filter(x=>x.approvalStatus==='approved'&&x.ownerId===o.ownerId&&x.destinationId===o.destinationId&&x.partnerId===o.partnerId&&x.verticalId===o.verticalId&&info[x.id]?.program===code&&x.id!==o.id)
}
export function childTotal(listing:{pricingUnit?:unknown;priceAmount?:unknown;capacity?:unknown},count:number,kids:number,config:unknown){
 const info=tourInfo(config)
 if(listing.pricingUnit!=='per_person'||typeof listing.priceAmount!=='number'||!(listing.priceAmount>0)||typeof listing.capacity!=='number'||!Number.isSafeInteger(count)||count>60||count>listing.capacity||!Number.isSafeInteger(kids)||kids<1||kids>=count||info.childUsd===undefined)return
 const amount=Math.round((count-kids)*listing.priceAmount+kids*info.childUsd)
 return Number.isSafeInteger(amount)&&amount>0?amount:undefined
}

// A published departure is a request window. It does not imply verified seat availability.
export function parseDepartures(value:unknown):string[]|undefined {
 if(!Array.isArray(value)||value.length>180||new Set(value).size!==value.length)return
 for(const d of value){
  if(typeof d!=='string'||!/^\d{4}-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(d))return
  const day=d.slice(0,10)
  if(!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return
 }
 return [...value].sort()
}

import {destinationDay,destinationZone} from './destinationClock'
export function departureTimes(info:TourInfo|undefined,dest:string,date:string,now=new Date()){
 const today=destinationDay(dest,now)
 if(!info?.departures?.length||date<today)return []
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:destinationZone(dest),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 return info.departures.filter(x=>x.startsWith(date+' ')&&(date!==today||x.slice(11)>clock)).map(x=>x.slice(11))
}

// Request limits are published by the operator. They never constitute a seat hold.
export type TicketClass={performance:string;name:string;usd:number;limit:number}
export function parseTickets(rows:unknown,departures:string[]=[]):TicketClass[]|undefined{
 if(!Array.isArray(rows)||rows.length>500)return
 const result:TicketClass[]=[],seen=new Set<string>()
 for(const row of rows){
  if(typeof row!=='string')return
  const parts=row.split('|').map(x=>x.trim())
  const [performance,name,amount,count]=parts
  if(parts.length!==4||!departures.includes(performance)||!name||name.length>60||/[\r\n]/.test(name)||
    !/^[1-9]\d{0,4}$/.test(amount)||!/^([1-9]?\d|100)$/.test(count))return
  const key=performance+name.toLowerCase()
  if(seen.has(key))return
  seen.add(key)
  result.push({performance,name,usd:Number(amount),limit:Number(count)})
 }
 return result
}
export function ticketQuote(info:TourInfo|undefined,performance:string,selection:string,quantity:number){
 const ticket=parseTickets(info?.tickets,info?.departures)?.find(c=>c.performance===performance&&JSON.stringify(c)===selection)
 if(!ticket||!Number.isInteger(quantity)||quantity<1||quantity>ticket.limit)return
 return {...ticket,total:ticket.usd*quantity}
}

/** Local published sessions eligible for a request, not live stock. */
export function requestSessions(plan:TourInfo|undefined,dest:string,date:string,party:number,now=new Date()){
 if(!plan?.departures?.length||!Number.isInteger(party)||party<1||party>100)return []
 const today=destinationDay(dest,now)
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:destinationZone(dest),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 const cutoff=today+' '+clock
 const eligible=plan.tickets?new Set(parseTickets(plan.tickets,plan.departures)?.filter(c=>c.limit>=party).map(c=>c.performance)):null
 return plan.departures.filter(x=>x>cutoff&&(!date||x.startsWith(date+' '))&&(!eligible||eligible.has(x))).sort()
}

// A listed child rate can be zero. It is not evidence of safety or a minimum age.
export function offersChildFare(pricingUnit:string,info?:TourInfo){
 return pricingUnit==='per_person' && Number.isSafeInteger(info?.childUsd) && (info?.childUsd??-1)>=0 &&
   Number.isInteger(info?.maxAge) && (info?.maxAge??0)>=1 && (info?.maxAge??18)<18
}
