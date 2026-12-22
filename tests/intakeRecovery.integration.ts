import assert from 'node:assert/strict'
import {it} from 'node:test'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {registerIncoming,recoverIncoming} from '../server/resortInbox'

it('six channels share one account across restart and concurrent retries',async()=>{
  assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^127\.0\.0\.1:\d+$/)
  const app=initializeApp({projectId:'demo-intake-'+Date.now()},'intake')
  try {
    const db=getFirestore(app)
    const batch=db.batch()
    const now=new Date()
    const row={userId:'test_guest',destinationId:'phuket',status:'new',createdAt:new Date(+now-1000),enquiryType:'service_enquiry'}
    const add=(id:string,data:object)=>batch.set(db.doc('enquiries/'+id),{...row,...data})
    for(let i=0;i<101;i++) add('closed'+i,{status:'closed'})
    for(const enquiryType of ['booking_inquiry','rental_booking','property_question','purchase_inquiry','service_enquiry','experience_enquiry'])
      add('z'+enquiryType,{enquiryType,createdAt:new Date(+now-100)})
    add('private',{enquiryType:'life_situation'})
    add('special',{enquiryType:'booking_inquiry',propertyId:'layantara-villa-resort'})
    add('expired',{createdAt:new Date(+now-90000000)})
    await batch.commit()
    const recover=()=>recoverIncoming(db,now,async()=>'manager')
    await Promise.all([recover(),registerIncoming(db,'zservice_enquiry','manager')])
    await recover()
    assert.equal((await db.collection('crmOpportunities').get()).size,6)
    // The help request alerts the team too, but never becomes a sales deal.
    for(const path of ['resortIntake','resortOutbox','leadDesk','users/manager/notifications'])
      assert.equal((await db.collection(path).get()).size,7,path)
    assert.equal((await db.doc('crmOpportunities/private').get()).exists,false)
    assert.equal((await db.collection('crmClients').get()).size,1)
    for(const deal of (await db.collection('crmOpportunities').get()).docs){
      assert.equal(deal.get('assigned'),'manager')
      assert.equal(deal.get('amount'),0)
      assert.equal((await deal.ref.collection('history').get()).size,1)
    }
  }finally{await deleteApp(app)}
})
