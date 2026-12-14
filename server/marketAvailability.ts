import type {Firestore} from 'firebase-admin/firestore'
import {stayRange} from '../src/domain/realEstate'
import {addDaysToIso} from '../src/utils/pricingCalendar'

// Run in the settlement transaction so a supplier closure, withdrawal or
// released hold cannot race the transition to escrow.
export async function marketAvailability(db:Firestore, order:FirebaseFirestore.DocumentSnapshot, tx?:FirebaseFirestore.Transaction){
 const service=order.ref.parent.id==='serviceTickets'
 const id=order.get(service?'providerId':'stayId')
 if(!id)return service?'Missing provider':null
 const read=(ref:FirebaseFirestore.DocumentReference)=>tx?tx.get(ref):ref.get()
 const [direct,catalog]=await Promise.all([service?'serviceProviders':'charters','catalogOfferings'].map(c=>read(db.collection(c).doc(id))))
 if(!direct.exists&&!catalog.exists){
   // Lodging is checked separately by the stay rules.
   return service||order.get('verticalKey')==='experience_charter'?'Listing withdrawn':null
 }
 const listing=direct.exists?direct:catalog
 if((direct.exists&&catalog.exists)||listing.get('approvalStatus')!=='approved'||order.get('calendarDecision')==='unavailable') return 'Listing unavailable'
 const start=order.get(service?'dateScheduled':'checkInDate')
 const qty=order.get(service?'quantity':'durationMonths')??1
 if(!Number.isSafeInteger(qty)||qty<1||typeof start!=='string')return 'Invalid reservation'
 const unit=listing.get('pricingUnit')
 let exclusive=!service&&direct.exists
 if(catalog.exists){
   const vertical=listing.get('verticalId')
   if(!vertical||vertical==='restaurants')return 'Invalid booking category'
   const category=await read(db.collection('catalogVerticals').doc(vertical))
   if(!category.get('isActive')||(category.get('group')==='services')!==service)return 'Category unavailable'
   exclusive=category.get('group')==='mobility'||(vertical==='sea_programs'&&unit==='per_trip')
   if(unit==='per_person'&&qty>listing.get('capacity'))return 'Capacity reduced'
 }
 if(exclusive&&direct.exists&&order.get('guestsCount')!==undefined){
   const passengers=order.get('guestsCount')
   if(!Number.isSafeInteger(passengers)||passengers<1||!(passengers<=listing.get('capacity')))return 'Insufficient passenger capacity'
 }
 const count=exclusive&&(direct.exists||unit==='per_day'||unit==='monthly')?qty:1
 const range=stayRange(start,count,unit==='monthly'?'months':'days')
 if(!range||range.days>480)return 'Invalid reservation interval'
 const resource=id.replace(/[^a-zA-Z0-9_-]/g,'_').slice(0,80)
 const refs=Array.from({length:range.days},(_,i)=>db.collection('inventoryLocks').doc(resource+'__'+addDaysToIso(start,i)))
 const locks=await (tx?tx.getAll(...refs):db.getAll(...refs))
 for(const lock of locks){
   if(!exclusive&&!lock.exists)continue
   if(lock.get('supplierBlock')||lock.get('bookingId')!==order.id||lock.get('resourceId')!==resource||
      lock.get('slot')!==lock.id.slice(-10)||lock.get('userId')!==order.get('userId'))return 'Reservation unavailable or hold lost'
 }
 return null
}
