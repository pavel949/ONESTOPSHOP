import type {BookingRecord,Invoice,ServiceTicket} from '../types'
type Order = BookingRecord | ServiceTicket

// A snapshot for the guest, never a bearer credential or an admission ticket.
export function guestVoucher(order:Order,invoice:Invoice|undefined,user:string){
 const booking='stayId' in order
 if(!invoice||!user||order.userId!==user||invoice.userId!==user||
    invoice.referenceId!==order.id||invoice.billingType!==(booking?'rental':'service')||
    invoice.destinationId!==order.destinationId||invoice.cancelledAt||invoice.reviewRequired||
    invoice.partialRefundUsd||!['escrow','paid'].includes(invoice.status)||
    invoice.amount!==(booking?order.totalAmount:order.price)||!(invoice.amount>0))return
 if(booking){
   if(!(order.verticalKey?order.verticalKey==='experience_charter':/^(ch_|off_)/.test(order.stayId))||
      !['escrow','active','completed'].includes(order.status)||order.calendarDecision==='unavailable')return
 }else if(!['assigned','in_progress','completed'].includes(order.status))return
 const date=booking?order.checkInDate:order.dateScheduled
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return
 return {id:order.id,title:(booking?order.stayTitle:order.providerName).replace(/[\r\n]+/g,' '),date,
  amount:invoice.amount,guests:booking?order.guestsCount:undefined,
  days:booking&&order.durationUnit==='days'&&order.durationMonths>1?order.durationMonths:undefined,
  escrow:invoice.status==='escrow'}
}
