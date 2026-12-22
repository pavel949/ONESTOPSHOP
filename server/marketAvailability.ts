import {quoteOnlyService} from '../src/domain/serviceCheckout';
import {catalogTrack,charterTrack} from '../src/domain/partnerScope';
import {canCommitPartner} from './partnerCommitment';
import {enoughFlowerStock,afterFlowerCutoff,flowerStockKey} from './flowerCutoff';
import {stayAvailability} from './stayAvailability'
import {childTotal} from '../src/domain/tourPrograms'
import {parseTerms,validateRoute} from '../src/domain/yachtOptions'
import {poolUsage} from './marketPool'
import type {Firestore} from 'firebase-admin/firestore'
import {stayRange} from '../src/domain/realEstate'
import {addDaysToIso} from '../src/utils/pricingCalendar'

// Run in the settlement transaction so a supplier closure, withdrawal or
// released hold cannot race the transition to escrow.
export async function marketAvailability(db:Firestore, order:FirebaseFirestore.DocumentSnapshot, tx?:FirebaseFirestore.Transaction){
 const service=order.ref.parent.id==='serviceTickets'
 if(order.get('calendarDecision')==='unavailable')return 'Partner reported unavailable dates'
 if(order.id.startsWith('prbk_')&&!service&&!order.get('stayId'))return 'Missing property'
 const id=order.get(service?'providerId':'stayId')
 if(!id)return service?'Missing provider':null
 const read=(ref:FirebaseFirestore.DocumentReference)=>tx?tx.get(ref):ref.get()
 // Property reservations are unambiguous. A same-ID catalogue or charter
 // document must never bypass property withdrawal, capacity or hold checks.
 if(!service&&order.id.startsWith('prbk_')){
   const property=await read(db.collection('properties').doc(id))
   return property.exists?stayAvailability(db,order,property,tx):'Property withdrawn'
 }
 const [direct,catalog]=await Promise.all([service?'serviceProviders':'charters','catalogOfferings'].map(c=>read(db.collection(c).doc(id))))
 if(!direct.exists&&!catalog.exists){
   if(!service){
     const property=await read(db.collection('properties').doc(id))
     if(property.exists)return stayAvailability(db,order,property,tx)
   }
   return service||order.get('verticalKey')==='experience_charter'?'Listing withdrawn':null
 }
 const listing=direct.exists?direct:catalog
 if((direct.exists&&catalog.exists)||listing.get('approvalStatus')!=='approved'||order.get('calendarDecision')==='unavailable') return 'Listing unavailable'
 if(service && order.get('status')==='pending' && quoteOnlyService(listing.data()!))return 'Vehicle rental requires a quote'
 if(direct.exists && order.get('status')==='pending' &&
   !await canCommitPartner(db,listing.data()!,tx,'pending',service?'service_provider':charterTrack(listing.get('category'))))return 'Partner unavailable'
 const start=order.get(service?'dateScheduled':'checkInDate')
 const qty=order.get(service?'quantity':'durationMonths')??1
 if(!Number.isSafeInteger(qty)||qty<1||typeof start!=='string')return 'Invalid reservation'
 if(service && (listing.get('verticalId')==='flowers'||(listing.get('category')==='household'&&['bouquet','basket'].includes(listing.get('offerType')))) && listing.get('destinationId')){
   const destination=listing.get('destinationId')
   const stock=await read(db.collection('slotFlowerStock').doc(flowerStockKey(listing.get('ownerId'),destination,listing.ref.parent.id,id)))
   if(afterFlowerCutoff(destination,start,stock.get('cutoff')))return 'Same-day delivery cutoff passed'
   if(!enoughFlowerStock(stock.data(),qty))return 'Insufficient flower stock'
   // Only the slot transaction holds both ingredients and delivery capacity.
   if(stock.exists)return 'Choose a delivery slot to reserve flower stock'
 }
 const route=order.get('yachtRoute')
 if(route){
   if(service||!direct.exists||listing.get('category')!=='yacht'||!order.get('guestsCount'))return 'Invalid vessel'
   const registry=await read(db.collection('platformRegistries').doc('yachts_'+listing.get('destinationId')))
   const gross=validateRoute(parseTerms(registry.data()?.payload?.boats?.[id]),route,qty)
   if(!gross||order.get('totalAmount')+(order.get('promoDiscountAmount')??0)!==gross)return 'Route price changed'
 }
 const program=!service&&catalog.exists&&listing.get('destinationId')
   ? (await read(db.collection('platformRegistries').doc('tour_programs_'+listing.get('destinationId')))).data()?.payload?.programs?.[id]
   : undefined
 // Dated programmes require operator confirmation. An old cart cannot claim a seat.
 if(program?.departures!==undefined)return 'Scheduled departures require operator confirmation'
 const kids=order.get('childrenCount')
 if(kids!==undefined){
   if(service||!catalog.exists||!listing.get('destinationId')||order.get('guestsCount')!==qty)return 'Invalid family booking'
   const info=program
   const total=childTotal({pricingUnit:listing.get('pricingUnit'),priceAmount:listing.get('priceAmount'),capacity:listing.get('capacity')},qty,kids,info)
   if(!total||info.childUsd!==order.get('childUsd')||info.maxAge!==order.get('childMaxAge')||
     order.get('totalAmount')+(order.get('promoDiscountAmount')??0)!==total)return 'Child tariff changed'
 }
 const unit=listing.get('pricingUnit')
 let exclusive=!service&&direct.exists
 if(catalog.exists){
   const vertical=listing.get('verticalId')
   if(!service&&unit==='per_trip'&&vertical==='sea_programs'&&qty!==1)return 'One charter per booking'
   if(!vertical||vertical==='restaurants')return 'Invalid booking category'
   const category=await read(db.collection('catalogVerticals').doc(vertical))
   if(!category.get('isActive')||(category.get('group')==='services')!==service)return 'Category unavailable'
   if(order.get('status')==='pending' && !await canCommitPartner(db,listing.data()!,tx,'pending',catalogTrack(category.get('group'))))return 'Partner unavailable'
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
 if(!service&&!exclusive&&catalog.exists&&unit==='per_person'){
   const pool=await poolUsage(db,listing,start,tx,order)
   if(qty>pool.remaining)return 'Not enough seats for this party'
 }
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
