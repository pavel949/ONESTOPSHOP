import {randomUUID} from 'node:crypto'
import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {marketAvailability} from '../server/marketAvailability'
assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^(127\.0\.0\.1|localhost):\d+$/)
const app=initializeApp({projectId:'demo-onestop'},'stay-availability')
const db=getFirestore(app)
after(async()=>{await deleteApp(app)})
test('guest limits, calendar conflicts and exact holds for single-unit properties and room types',async()=>{
 const id=randomUUID()
 const property=db.doc('properties/'+id)
 const order=db.doc('bookings/prbk_'+id)
 const other=db.doc('bookings/other_'+id)
 const day='2030-02-01'
 const row={stayId:id,checkInDate:day,durationUnit:'days',durationMonths:1,userId:'guest',status:'pending',guestsCount:3}
 const verify=()=>db.runTransaction(async tx=>marketAvailability(db,await tx.get(order),tx))
 await order.set(row)
 await db.doc('catalogOfferings/'+id).set({approvalStatus:'approved'})
 await db.doc('charters/'+id).set({approvalStatus:'approved'})
 assert.equal(await verify(),'Property withdrawn')
 await property.set({maxGuests:2,approvalStatus:'approved',legal:{rentalLicense:'hotel_licensed',reviewedAt:'2026-12-11'}})
 assert.match(String(await verify()),/guests/)
 await order.update({guestsCount:2})
 assert.match(String(await verify()),/hold/)
 const resourceId=id+'_room'
 const lock=db.doc('inventoryLocks/'+resourceId+'__'+day)
 await lock.set({resourceId,bookingId:order.id,userId:'guest',slot:day})
 assert.equal(await verify(),null)
 await other.set({...row,status:'escrow'})
 assert.match(String(await verify()),/No units/)
 await other.update({status:'cancelled'})
 await property.collection('unitTypes').doc('room').set({availableCount:1,maxGuests:1})
 assert.match(String(await verify()),/Select a unit/)
 await order.update({unitId:'room'})
 assert.match(String(await verify()),/guests/)
 await order.update({guestsCount:1})
 assert.equal(await verify(),null)
 await lock.update({userId:'other'})
 assert.match(String(await verify()),/hold/)
})
