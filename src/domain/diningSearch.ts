/** Restaurant directory cards carry no capacity, schedule or price guarantees. */
export function diningCounts(offers:number, directory:number, hasFilters:boolean) {
 const guides=hasFilters?0:directory
 return {offers,guides,total:offers+guides}
}
export function tableFits(remaining:number, guests:number, hour:number, preferred:string) {
 return Number.isSafeInteger(guests)&&guests>0&&guests<=100&&Number.isSafeInteger(remaining)&&guests<=remaining&&Number.isInteger(hour)&&hour>=0&&hour<24&&(!preferred||String(hour)===preferred)
}

type TableWindow = {hour:number; capacity:number}
type OpenTable = {hour:number; remaining:number}
/** Include only published, unclosed shifts that can accommodate the group when released. */
export function waitlistHours(shifts:TableWindow[],slots:OpenTable[],party:number,preferred:string){
 if(!Number.isSafeInteger(party)||party<1||party>100)return []
 return [...new Set(shifts.filter(s=>Number.isInteger(s.hour)&&s.hour>=0&&s.hour<24&&
   Number.isSafeInteger(s.capacity)&&tableFits(s.capacity,party,s.hour,preferred)&&
   !slots.some(o=>o.hour===s.hour&&o.remaining>=party)).map(s=>s.hour))].sort((a,b)=>a-b)
}

/** Local hours with at least one table that fits the whole party; never pool tables. */
export function tableHours(slots:OpenTable[],party:number){
 if(party>100)return []
 return [...new Set(slots.filter(s=>Number.isInteger(s.hour)&&s.hour>=0&&s.hour<24&&
   Number.isSafeInteger(s.remaining)&&tableFits(s.remaining,party,s.hour,'')).map(s=>s.hour))].sort((a,b)=>a-b)
}

import {destinationDay,destinationZone} from './destinationClock'
/** Whole-hour seatings must start strictly after the restaurant's local time. */
export function firstTableHour(destination:string,date:string,now=new Date()){
 const today=destinationDay(destination,now)
 if(date<today)return 24
 if(date>today)return 0
 return Number(new Intl.DateTimeFormat('en-GB',{
  timeZone:destinationZone(destination),hour:'2-digit',hourCycle:'h23'
 }).format(now))+1
}

type ResourceSlot=OpenTable & {resourceId:string}
export function tableStillOpen(
 fresh:{slots:ResourceSlot[];version:number},version:number,chosen:ResourceSlot,
 guests:number,destination:string,date:string,now=new Date()
){
 return fresh.version===version&&chosen.hour>=firstTableHour(destination,date,now)&&
   fresh.slots.some(slot=>slot.resourceId===chosen.resourceId&&slot.hour===chosen.hour&&
     tableFits(slot.remaining,guests,slot.hour,''))
}
