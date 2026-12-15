import type {BookingRecord,Invoice} from '../types'
import {reportableInvoice} from './financialSummary'

// Arrival cohort. Nights are booking nights, not occupied unit-nights for multi-villa bookings.
export function nightlyPerformance(bookings:BookingRecord[], invoices:Invoice[], region:string,month:string,property=''){
 const confirmed=new Map<string,BookingRecord>()
 let cancelled=0,pending=0,nights=0,gross=0,invalid=0,commission=0,paid=0
 const properties=new Set<string>()
 for(const b of bookings){
  if(b.destinationId!==region||b.durationUnit!=='days'||
     (b.verticalKey!=='short_term_rental'&&!(b.stayId==='layantara-villa-resort'&&b.durationMonths<28)))continue
  properties.add(b.stayId)
  if((property&&b.stayId!==property)||(month&&!b.checkInDate?.startsWith(month+'-')))continue
  if(b.status==='cancelled'){cancelled++;continue}
  if(b.status==='pending'){pending++;continue}
  if(!['active','completed','escrow'].includes(b.status)||!Number.isSafeInteger(b.durationMonths)||b.durationMonths<1||
    (b.currencyCode&&b.currencyCode!=='USD')||!Number.isSafeInteger(Math.round(b.totalAmount*100))||b.totalAmount<0){
   invalid++;continue
  }
  confirmed.set(b.id,b)
  gross+=Math.round(b.totalAmount*100)
  nights+=b.durationMonths
 }
 const byBooking=new Map<string,Invoice[]>()
 for(const i of invoices){
  if(i.destinationId!==region||i.billingType!=='rental'||i.status!=='paid'||!confirmed.has(i.referenceId))continue
  const group=byBooking.get(i.referenceId)??[]
  group.push(i)
  byBooking.set(i.referenceId,group)
 }
 for(const [id,group] of byBooking){
  const i=group[0],b=confirmed.get(id)!
  if(group.length!==1||!reportableInvoice(i)||i.reviewRequired||i.userId!==b.userId||
    Math.round(i.amount*100)!==Math.round(b.totalAmount*100)){invalid++;continue}
  paid++;commission+=Math.round(i.platformCommission*100)
 }
 return {properties:[...properties].sort(),confirmed:confirmed.size,pending,cancelled,nights,
   averageStay:confirmed.size?nights/confirmed.size:null,gross:gross/100,commission:commission/100,paid,invalid}
}
