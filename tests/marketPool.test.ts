import { randomUUID } from 'node:crypto'
import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { marketAvailability } from '../server/marketAvailability'
import { setSupplierAvailability } from '../server/supplierAvailability'

assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^(127\.0\.0\.1|localhost):\d+$/)
const app=initializeApp({projectId:'demo-onestop'},'pool')
const db=getFirestore(app)
after(async()=>{await deleteApp(app)})
test('Shared tours enforce supplier quotas, overlapping parties, basket aggregation and reuse after cancellation',async()=>{
 const key=randomUUID()
 const date=new Date(Date.now()+86400000).toISOString().slice(0,10)
 const listing=db.doc('catalogOfferings/'+key)
 await listing.set({id:key,ownerId:'supplier',capacity:8,approvalStatus:'approved',pricingUnit:'per_person',verticalId:key})
 await db.doc('catalogVerticals/'+key).set({isActive:true,group:'experiences'})
 const body={source:'catalogOfferings',resourceId:key,from:date,through:date,quota:5}
 assert.equal(await setSupplierAvailability(db,'intruder',body),403)
 assert.equal(await setSupplierAvailability(db,'supplier',{...body,quota:9}),400)
 assert.equal(await setSupplierAvailability(db,'supplier',body),200)
 const orders=await Promise.all([1,2].map(n=>db.collection('bookings').add({stayId:key,durationMonths:3,status:'pending',checkInDate:date,paymentReference:key+n})))
 async function confirm(i:number){
   return db.runTransaction(async tx=>{
     const snap=await tx.get(orders[i])
     const failure=await marketAvailability(db,snap,tx)
     if(!failure)tx.update(snap.ref,{status:'escrow'})
     return !failure
   })
 }
 const result=await Promise.all([confirm(0),confirm(1)])
 assert.equal(result.filter(Boolean).length,1)
 await orders[result.indexOf(true)].update({status:'cancelled'})
 assert.equal(await confirm(result.indexOf(false)),true)
 assert.equal(await setSupplierAvailability(db,'supplier',{...body,quota:null}),200)
 await orders[0].update({status:'pending',paymentReference:key})
 await orders[1].update({status:'pending',paymentReference:key,durationMonths:6})
 assert.equal(await confirm(0),false)
})

test('family rate is revalidated against supplier terms before capture',async()=>{
 const id=randomUUID()
 await db.doc('catalogOfferings/'+id).set({destinationId:id,approvalStatus:'approved',pricingUnit:'per_person',verticalId:id,priceAmount:100,capacity:5})
 await db.doc('catalogVerticals/'+id).set({isActive:true,group:'experiences'})
 const terms=db.doc('platformRegistries/tour_programs_'+id)
 await terms.set({payload:{programs:{[id]:{maxAge:12,childUsd:40}}}})
 const order=await db.collection('bookings').add({stayId:id,checkInDate:'2030-01-01',durationMonths:3,guestsCount:3,childrenCount:1,childUsd:40,childMaxAge:12,totalAmount:240})
 const snap=await order.get()
 assert.equal(await marketAvailability(db,snap),null)
 await terms.set({payload:{programs:{[id]:{maxAge:11,childUsd:40}}}})
 assert.equal(await marketAvailability(db,snap),'Child tariff changed')
})
