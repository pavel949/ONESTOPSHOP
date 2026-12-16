import {destinationDay} from './destinationClock'
const key='oss_arrival_transfer_v1'
export function arrivalDraft(state:string,arrival:string,people:number,now=new Date()){
  if(state!=='confirmed'||!Number.isSafeInteger(people)||people<1||people>8||
    !/^20\d\d-\d\d-\d\d$/.test(arrival)||!Number.isFinite(Date.parse(arrival))||
    new Date(arrival).toISOString().slice(0,10)!==arrival||arrival<destinationDay('phuket',now))return
  return {arrival,people,expires:now.getTime()+60000}
}
export function prepareArrival(arrival:string,people:number){
  const draft=arrivalDraft('confirmed',arrival,people)
  try{if(draft)sessionStorage.setItem(key,JSON.stringify(draft))}catch{/* form remains usable without storage */}
}
export function consumeArrival(){
  try{
    const raw=sessionStorage.getItem(key)
    if(!raw)return
    sessionStorage.removeItem(key)
    const draft=JSON.parse(raw)
    if(Number.isSafeInteger(draft.expires)&&draft.expires>Date.now()&&draft.expires<=Date.now()+60000)
      return arrivalDraft('confirmed',draft.arrival,draft.people)
  }catch{/* Ignore corrupt or disabled storage. */}
}

type TransferLink = Pick<import('../types').ServiceTicket,'relatedBookingId'|'category'|'status'>
// Call with the signed-in guest's tickets only. Pending requests also prevent duplicate offers.
export function hasStayTransfer(tickets: readonly TransferLink[], bookingId?:string){
  return Boolean(bookingId && tickets.some(ticket=>ticket.relatedBookingId===bookingId &&
    ticket.status!=='cancelled' && /^(?:airport[ _-]?)?transfers?(?:[ _-]airport)?$|^трансфер$/i.test(ticket.category?.trim())))
}
