import type {Firestore} from 'firebase-admin/firestore'
import {serial,type Inventory} from './layantaraModel'

export async function stockWeek(db:Firestore,inv:Inventory,start:string){
 const first=serial(start)
 const stays=inv.bookings.filter(b=>b.status!=='Cancelled'&&serial(b.arrival)<first+7&&serial(b.departure)>first)
 const links=stays.length?await db.getAll(...stays.map(b=>db.doc('resortLinks/'+b.id))):[]
 const ids=links.map(l=>l.get('id')).filter(id=>typeof id==='string'&&id&&!id.includes('/'))
 const orders=ids.length?await db.getAll(...ids.map(id=>db.doc('bookings/stay_'+id))):[]
 return {start,days:Array.from({length:7},(_,i)=>first+i>=inv.start&&first+i<inv.end),stays:stays.map(({i:_,...stay},i)=>{
   const order=orders.find(o=>o.exists&&o.id==='stay_'+links[i].get('id')&&o.get('externalReservation')===stay.id&&o.get('status')!=='cancelled')
   const amount=order?.get('grossSatang')
   return {...stay,bookingId:order?.id,gross:order&&order.get('checkInDate')===stay.arrival&&order.get('checkOutDate')===stay.departure&&Number.isSafeInteger(amount)&&amount>0?amount:undefined}
 })}
}
