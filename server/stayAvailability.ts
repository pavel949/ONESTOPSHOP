import { regionalNightlyCheck } from './regionalStay';
import {canCommitPartner} from './partnerCommitment';
import type {Firestore} from 'firebase-admin/firestore'
import {arrivalTerms,bookingNotice} from '../src/domain/residenceTerms'
import {addDaysToIso} from '../src/utils/pricingCalendar'
import {fullDuring,rentalProblem} from '../src/domain/rentalGuard'
import {minAllowedStayDays,stayRange} from '../src/domain/realEstate'
import {roomPages} from '../src/domain/roomCapacity'

export async function stayAvailability(db:Firestore,snap:FirebaseFirestore.DocumentSnapshot,
 propertySnap:FirebaseFirestore.DocumentSnapshot,tx?:FirebaseFirestore.Transaction){
  const b=snap.data()!
  if(propertySnap.get('approvalStatus')&&propertySnap.get('approvalStatus')!=='approved')return 'Property withdrawn'
  if(b.calendarDecision==='unavailable'||b.cancelledAt||b.status==='cancelled')return 'Reservation unavailable'
  if(b.status==='pending' && !await canCommitPartner(db,propertySnap.data()!,tx,'pending','property_owner'))return 'Partner unavailable'
  const range = stayRange(b.checkInDate || '', Number(b.durationMonths) || 0, b.durationUnit === 'days' ? 'days' : 'months');
  if (!range) return 'Invalid booking interval';
  if(rentalProblem(range.start,Number(b.durationMonths),b.durationUnit??'months',b.unitId,undefined,propertySnap.get('rateCard')?.dateOverrides))
    return 'Calendar closed or invalid interval';
  // Evaluate notice when the request was made, even if money arrives later.
  const requestedAt=snap.get('createdAt')?.toDate?.();
  if(requestedAt && bookingNotice(propertySnap.get('rateCard'),range.start,b.unitId,propertySnap.get('destinationId'),requestedAt).closed)return 'Booking deadline passed';
  if(b.durationUnit==='days' && range.days<arrivalTerms(propertySnap.get('rateCard'),range.start,b.unitId).minNights)return 'Below arrival minimum';
  const minDays = minAllowedStayDays(propertySnap.data()!.legal);
  if (range.days < minDays) return `Stay is shorter than the ${minDays}-day minimum for this property`;

  if (b.status === 'pending' && b.durationUnit === 'days') {
    const problem = await regionalNightlyCheck(db, tx, propertySnap.get('destinationId'), range.days);
    if (problem) return problem;
  }
  const unitRef=b.unitId?propertySnap.ref.collection('unitTypes').doc(b.unitId):undefined
  const unit=unitRef?(await (tx?tx.get(unitRef):unitRef.get())).data():undefined
  if(b.unitId&&!unit)return 'Unit withdrawn'
  if(!b.unitId&&b.durationUnit==='days'){
    const types=propertySnap.ref.collection('unitTypes').limit(1)
    if(propertySnap.get('unitSummaries')?.length||!(await (tx?tx.get(types):types.get())).empty)return 'Select a unit'
  }
  const capacity=unit?.availableCount??(unit?0:1)
  const guests=b.guestsCount??1
  const bedrooms=unit?.bedrooms??propertySnap.get('bedrooms')
  const max=unit?.maxGuests??propertySnap.get('maxGuests')??Math.max(2,(bedrooms||(unit?1:2))*2)
  if(!Number.isSafeInteger(guests)||guests<1||!Number.isSafeInteger(max)||guests>Math.min(max,100))return 'Too many guests or invalid capacity'
  if(!Number.isSafeInteger(capacity)||capacity<1||capacity>5000)return 'No units left for these dates'
  if(unit&&rentalProblem(range.start,b.durationMonths,b.durationUnit??'months',b.unitId,unit))return 'Unit unavailable for this interval'
  if(snap.id.startsWith('prbk_')){
    const locks=db.collection('inventoryLocks').where('bookingId','==',snap.id).limit(range.days+1)
    const held=await (tx?tx.get(locks):locks.get())
    const resource=held.docs[0]?.get('resourceId')
    const prefix=b.stayId.slice(0,80)+'_'
    const validResource=b.unitId?[...roomPages(prefix+b.unitId.slice(0,30),capacity)].some(page=>page.includes(resource)):
      typeof resource==='string'&&resource.startsWith(prefix)
    const days=new Set(Array.from({length:range.days},(_,i)=>addDaysToIso(range.start,i)))
    if(!validResource||held.size!==range.days||held.docs.some(lock=>lock.get('userId')!==b.userId||
      lock.get('resourceId')!==resource||lock.id!==resource+'__'+lock.get('slot')||!days.delete(lock.get('slot'))))
      return 'Stay inventory hold missing or changed'
  }
  const buffer=Math.max(0,Math.min(3,Math.floor(propertySnap.get('rateCard')?.prepBufferDays??0)))
  const query=db.collection('bookings').where('stayId','==',b.stayId).where('status','in',['pending','escrow','active'])
  const others=await (tx?tx.get(query):query.get())
  const overlapping=others.docs.flatMap(d=>{
    const o=d.data()
    if(d.id===snap.id||o.cancelledAt||(b.unitId&&o.unitId&&o.unitId!==b.unitId))return []
    const r=stayRange(o.checkInDate||'',Number(o.durationMonths)||0,o.durationUnit==='days'?'days':'months')
    return r?[{start:addDaysToIso(r.start,-buffer),end:addDaysToIso(r.end,buffer)}]:[]
  })
  if(fullDuring(range,capacity,overlapping))return 'No units left for these dates'
  return null
}
