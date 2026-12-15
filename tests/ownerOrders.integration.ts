import {test} from 'node:test'
import assert from 'node:assert/strict'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {ownerOrders} from '../server/ownerOrders'
import type {BusinessReport} from '../server/businessReport'
test('owner projection isolates regions, suppresses direct order mirrors and skips contact fields',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/)
 const app=initializeApp({projectId:'demo-owner-dimensions'})
 try{
  const db=getFirestore(app)
  const base={destinationId:'phuket',userId:'c1',clientPhone:'never-report',notes:'private',stayId:'x'}
  await Promise.all([db.doc('bookings/a').set(base),db.doc('bookings/b').set({...base,destinationId:'bali'}),db.doc('bookings/c').set({...base,directOrderId:'direct'}),db.doc('catalogOfferings/x').set({destinationId:'phuket',verticalId:'transfer'})])
  const report={destination:'phuket',rows:[{orderSource:'bookings',orderId:'a',assetSource:'catalogOfferings',assetId:'x'}]} as BusinessReport
  const data=await db.runTransaction(tx=>ownerOrders(db,tx,report),{readOnly:true})
  assert.equal(data?.length,1)
  assert.equal(data?.[0].vertical,'transfer')
  assert.doesNotMatch(JSON.stringify(data),/private|never-report/)
 }finally{await deleteApp(app)}
})

test('owner projection crosses the former per-source cap with stable unique keys',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/)
 const app=initializeApp({projectId:'demo-owner-volume'},'volume')
 try{
  const db=getFirestore(app)
  for(let start=0;start<5001;start+=500){
   const batch=db.batch()
   for(let i=start;i<Math.min(start+500,5001);i++)batch.set(db.doc('bookings/o'+i),{
    destinationId:'phuket',verticalKey:'short_term_rental',category:'villa',userId:'g'+i})
   await batch.commit()
  }
  const report={destination:'phuket',rows:[]} as unknown as BusinessReport
  const rows=await db.runTransaction(tx=>ownerOrders(db,tx,report),{readOnly:true})
  assert.equal(rows?.length,5001)
  assert.equal(new Set(rows?.map(r=>r.key)).size,5001)
  assert.ok(rows?.every(r=>r.vertical==='short_term_rental'))
 }finally{await deleteApp(app)}
})
