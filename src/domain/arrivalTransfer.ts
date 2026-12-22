import {destinationDay} from './destinationClock'
import {customerStays} from './customerStay'
import type {BookingRecord} from '../types'
const key='oss_arrival_transfer_v1'
export function arrivalDraft(state:string,arrival:string,people:number,now=new Date(),relatedBookingId?:unknown){
  if(state!=='confirmed'||!Number.isSafeInteger(people)||people<1||people>8||
    !/^20\d\d-\d\d-\d\d$/.test(arrival)||!Number.isFinite(Date.parse(arrival))||
    new Date(arrival).toISOString().slice(0,10)!==arrival||arrival<destinationDay('phuket',now))return
  if(relatedBookingId!==undefined&&(typeof relatedBookingId!=='string'||! /^[a-zA-Z0-9_-]{1,128}$/.test(relatedBookingId)))return
  return {arrival,people,expires:now.getTime()+60000,...(relatedBookingId!==undefined?{relatedBookingId}: {})}
}
export function prepareArrival(arrival:string,people:number,relatedBookingId?:string){
  const draft=arrivalDraft('confirmed',arrival,people,new Date(),relatedBookingId)
  try{if(draft)sessionStorage.setItem(key,JSON.stringify(draft))}catch{/* form remains usable without storage */}
}
export function consumeArrival(){
  try{
    const raw=sessionStorage.getItem(key)
    if(!raw)return
    sessionStorage.removeItem(key)
    return readArrivalDraft(raw)
  }catch{/* Ignore corrupt or disabled storage. */}
}

// The one-shot draft stores a booking reference, not a confirmed entitlement.
// Recheck the authenticated user's live booking list before linking the request.
export function readArrivalDraft(raw:string,now=new Date()){
  try{
    const draft=JSON.parse(raw)
    if(!Number.isSafeInteger(draft.expires)||draft.expires<=now.getTime()||draft.expires>now.getTime()+60000)return
    const checked=arrivalDraft('confirmed',draft.arrival,draft.people,now,draft.relatedBookingId)
    return checked&&{...checked,expires:draft.expires}
  }catch{/* Ignore corrupt or disabled storage. */}
}
export function confirmedTransferStays(rows:BookingRecord[],uid:string|undefined,destination:string){
  return customerStays(rows,uid,destination).filter(row=>row.status==='active')
}
export function latestConfirmedTransferStay(rows: BookingRecord[], uid: string | undefined, destination: string) {
  return confirmedTransferStays(rows, uid, destination)
    .filter(row => row.checkInDate)
    .sort((a, b) => b.checkInDate.localeCompare(a.checkInDate))[0];
}

export function resolveTransferBooking(rows:readonly BookingRecord[],requestedId:string){
  if(!requestedId)return {kind:'standalone'} as const
  if(!rows.some(row=>row.id===requestedId))return {kind:'invalid'} as const
  return {kind:'linked',id:requestedId} as const
}

type TransferLink = Pick<import('../types').ServiceTicket,'relatedBookingId'|'category'|'status'>
// Call with the signed-in guest's tickets only. Pending requests also prevent duplicate offers.
export function hasStayTransfer(tickets: readonly TransferLink[], bookingId?:string){
  return Boolean(bookingId && tickets.some(ticket=>ticket.relatedBookingId===bookingId &&
    ticket.status!=='cancelled' && /^(?:airport[ _-]?)?transfers?(?:[ _-]airport)?$|^трансфер$/i.test(ticket.category?.trim())))
}
