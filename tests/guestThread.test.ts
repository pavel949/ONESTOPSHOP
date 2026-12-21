import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guestSubject,guestTableText,protectedThread,threadState} from '../src/domain/guestThread'
const ru=(a:string)=>a
const en=(_:string,b:string)=>b
const slot='Table request · 2031-01-01 20:00 (Asia/Bangkok) · 2 guests'
const r={subjectTitle:'Table request · Bistro',id:'test',status:'scheduled' as const,message:slot+'\nSeating preference: outside\nTest guest note'}
test('generated labels are presentation-only and preserve guest notes',()=>{
 const original=JSON.stringify(r)
 assert.equal(guestSubject(r.subjectTitle,ru),'Запрос столика · Bistro')
 assert.equal(guestTableText(r,r.message,ru),'Запрос столика · 2031-01-01 20:00 (Asia/Bangkok) · Гостей: 2\nПожелание: На открытом воздухе\nTest guest note')
 assert.match(guestTableText(r,'Столик подтверждён · '+slot,en),/^Table confirmed/)
 assert.equal(guestTableText(r,'test · '+slot,ru),'test · '+slot)
 assert.equal(JSON.stringify(r),original)
})
test('a reply or agreed date is not booking confirmation and scheduled tables cannot be closed as a chat',()=>{
 assert.equal(threadState({...r,status:'replied'},en),'Reply received')
 assert.equal(threadState({...r,subjectTitle:'Trip'},en),'Date agreed')
 assert.equal(threadState(r,en),'Table confirmed')
 assert.equal(protectedThread(r),true)
 assert.equal(protectedThread({...r,status:'closed'}),false)
 assert.equal(protectedThread({...r,id:'slot_flow',subjectTitle:'Trip'}),true)
})

import {propertyConversation, enquiryTarget} from '../src/domain/guestThread'
import {propertyOperator} from '../server/resortInbox'

test('new property questions and booking requests reach myUNO while other marketplace recipients stay intact',async()=>{
  for(const kind of ['property_question','booking_inquiry','rental_booking','purchase_inquiry']){
    assert.equal(propertyConversation(kind),true)
    assert.equal(enquiryTarget(kind,'listing-manager'),undefined)
  }
  for(const kind of ['service_enquiry','experience_enquiry']){
    assert.equal(enquiryTarget(kind,'supplier'),'supplier')
  }
  const db={doc:(id:string)=>({get:async()=>({get:()=>id!=='admins/disabled'})})} as any
  for(const uid of ['','guest','disabled','illegal/uid']) assert.equal(await propertyOperator(db,'guest',async()=>uid),undefined)
  assert.equal(await propertyOperator(db,'guest',async()=>'verified'),'verified')
})
