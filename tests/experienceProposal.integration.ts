import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {initializeTestEnvironment} from '@firebase/rules-unit-testing'
import {doc, getDocFromServer, serverTimestamp, setDoc, updateDoc} from 'firebase/firestore'
import {changeExperienceProposal} from '../server/experienceProposal'
import {commitCrmReply} from '../src/services/crmThread'

test('supplier revises route and child seat, guest reopens and accepts only current terms',async()=>{
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? ''
  assert.match(host,/^127\.0\.0\.1:\d+$/)
  const projectId = 'demo-onestop'
  const env = await initializeTestEnvironment({projectId,firestore:{
    host:'127.0.0.1',port:Number(host.split(':')[1]),rules:readFileSync('firestore.rules','utf8')
  }})
  const app = initializeApp({projectId},'tour-proposal')
  try {
    const db = getFirestore(app)
    const id = 'enq_'+randomUUID()
    const supplier = 'operator_'+randomUUID()
    const guest = 'guest_'+randomUUID()
    const ref = (uid:string) => doc(env.authenticatedContext(uid,{email:uid+'@example.test',email_verified:true}).firestore(),'enquiries',id)
    const guestRef = ref(guest)
    const supplierRef = ref(supplier)
    const partner = db.doc('partnerAccounts/'+id)
    const listing = db.doc('catalogOfferings/'+id)
    await partner.set({userId:supplier,status:'approved',destinationId:'phuket',track:'experience_operator'})
    await db.doc('catalogVerticals/'+id).set({isActive:true,group:'experiences'})
    await listing.set({ownerId:supplier,partnerId:id,verticalId:id,approvalStatus:'approved',pricingUnit:'per_person',capacity:4,destinationId:'phuket'})
    const enquiry = {
      id,userId:guest,targetOwnerId:supplier,partnerId:id,serviceId:id,destinationId:'phuket',
      enquiryType:'experience_enquiry',subjectTitle:'Demo trip',clientName:'Guest',clientEmail:'guest@example.test',clientPhone:'',
      checkInDate:'2099-02-20',guests:3,experienceParty:{children:1,departure:'10:00'},message:'Request total',
      recipientEmail:'team@example.test',recipientWhatsApp:'000',status:'new',createdAt:serverTimestamp(),updatedAt:serverTimestamp()
    }
    const rates = {route:'North',adultCents:10000,childCents:5000,expires:'2099-02-19'}
    await assert.rejects(setDoc(guestRef,{...enquiry,experienceProposal:rates}),{code:'permission-denied'})
    await assert.rejects(setDoc(guestRef,{...enquiry,experienceParty:{children:3,departure:''}}),{code:'permission-denied'})
    await setDoc(guestRef,enquiry)
    await assert.rejects(updateDoc(guestRef,{'experienceParty.children':2,updatedAt:serverTimestamp()}),{code:'permission-denied'})
    await assert.rejects(updateDoc(supplierRef,{experienceProposal:rates,updatedAt:serverTimestamp()}),{code:'permission-denied'})
    const propose = (version:number,next=rates,uid=supplier)=>changeExperienceProposal(db,uid,{id,version,action:'propose',rates:next})
    const accept = (version:number,uid=guest)=>changeExperienceProposal(db,uid,{id,version,action:'accept'})
    assert.equal(await propose(0,rates,guest),403)
    assert.equal(await propose(0,rates,'unrelated'),403)
    assert.equal(await propose(0,{...rates,expires:'2001-01-01'}),409)
    assert.equal(await propose(0),200)
    await commitCrmReply(guestRef,{senderRole:'client',senderName:'Guest',sentAtText:'2026-01-01',text:'Any other routes?'})
    const revised = {...rates,route:'South',childCents:3550}
    assert.equal(await propose(1,revised),200)
    assert.equal(await propose(1,rates),409)
    assert.equal(await accept(1),409)
    assert.equal(await accept(2,supplier),403)
    assert.equal(await accept(2,'unrelated'),403)
    await partner.update({status:'suspended'})
    assert.equal(await accept(2),409)
    assert.equal(await propose(2),409)
    await partner.update({status:'approved'})
    await listing.update({capacity:2})
    assert.equal(await accept(2),409)
    await listing.update({capacity:4})
    const reopened = await getDocFromServer(ref(guest))
    assert.deepEqual(reopened.get('experienceProposal'),{...revised,version:2,totalCents:23550})
    assert.equal(reopened.get('status'),'replied')
    await assert.rejects(updateDoc(guestRef,{'experienceProposal.acceptedAt':'fake',updatedAt:serverTimestamp()}),{code:'permission-denied'})
    assert.deepEqual(await Promise.all([accept(2),accept(2)]),[200,200])
    assert.equal(await propose(2),409)
    const result = await getDocFromServer(ref(supplier))
    assert.ok(result.get('experienceProposal.acceptedAt'))
    assert.equal(result.get('status'),'new')
    assert.equal(result.get('messages').length,5)
    assert.match(result.get('messages').at(-1).text,/Guest accepted #2.*South.*235.50 USD/)
    assert.equal((await db.collection('invoices').where('userId','==',guest).get()).size,0)
  } finally {
    await env.cleanup()
    await deleteApp(app)
  }
})
