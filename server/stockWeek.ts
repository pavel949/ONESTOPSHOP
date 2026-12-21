import type {Firestore} from 'firebase-admin/firestore'
import {iso,today,serial,type Inventory} from './layantaraModel'

export async function stockWeek(db:Firestore,inv:Inventory,start:string){
 const first=serial(start)
 const stays=inv.bookings.filter(b=>b.status!=='Cancelled'&&serial(b.arrival)<first+7&&serial(b.departure)>first)
 const links=stays.length?await db.getAll(...stays.map(b=>db.doc('resortLinks/'+b.id))):[]
 const ids=links.map(l=>l.get('id')).filter(id=>typeof id==='string'&&id&&!id.includes('/'))
 const orders=ids.length?await db.getAll(...ids.map(id=>db.doc('bookings/stay_'+id))):[]
 const quotes=ids.length?await db.getAll(...ids.map(id=>db.doc('layantaraQuotes/'+id))):[]
 const costs=ids.length?await db.getAll(...ids.map(id=>db.doc('inventoryCosts/'+id))):[]
 const past=await db.getAll(...[1,7,30].map(n=>db.doc('inventoryDays/'+iso(serial(today())-n))))
 const history=past.map(d=>{
   if(!d.exists)return null
   const rows=d.get('rows') as Inventory['bookings']
   const inWeek=(s:Inventory['bookings'][number])=>serial(s.arrival)<first+7&&serial(s.departure)>first
   const active=(s:Inventory['bookings'][number])=>s.status!=='Cancelled'&&s.status!=='Pending'
   const previous=new Set(rows.filter(active).map(s=>s.id))
   return {added:stays.filter(s=>active(s)&&!previous.has(s.id)).map(s=>s.units.join(',')),cancelled:inv.bookings.filter(s=>s.status==='Cancelled'&&inWeek(s)&&previous.has(s.id)).map(s=>s.units.join(','))}
 })
 return {start,history,days:Array.from({length:7},(_,i)=>first+i>=inv.start&&first+i<inv.end),stays:stays.map(({i:_,...stay},i)=>{
   const order=orders.find(o=>o.exists&&o.id==='stay_'+links[i].get('id')&&o.get('externalReservation')===stay.id&&o.get('status')!=='cancelled')
   const amount=order?.get('grossSatang')
   const index=orders.indexOf(order!)
   const quote=quotes[index]?.get('quote')
   const commission=quote&&quote.grossSatang===amount&&Number.isSafeInteger(quote.commissionSatang)?quote.commissionSatang:undefined
   return {...stay,commission,cost:costs[index]?.get('amount') as number|undefined,bookingId:order?.id,gross:order&&order.get('checkInDate')===stay.arrival&&order.get('checkOutDate')===stay.departure&&Number.isSafeInteger(amount)&&amount>0?amount:undefined}
 })}
}
