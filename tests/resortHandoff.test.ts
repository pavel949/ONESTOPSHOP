import test from 'node:test'
import assert from 'node:assert/strict'
import {selectionStillQuoted,resortEnquiry} from '../src/domain/resortLookup'

test('group quote is invalidated in full when minimum, rate, capacity or inventory changes',()=>{
 const a={code:'V1',fit:'fits' as const,total:500000}
 const b={code:'V2',fit:'review' as const,total:null}
 const selected=[a,b]
 const current=(options:typeof selected, minimum=2)=>selectionStillQuoted(selected,{options,minimum},2)
 assert.ok(current([b,a]))
 assert.equal(current([a]),false)
 assert.equal(current([a,b],3),false)
 assert.equal(current([{...a,total:500001},b]),false)
 assert.equal(current([a,{...a,code:'V2'}]),false)
 assert.equal(current([a,{...b,total:500000}]),false)
})

test('manual calendar handoff retains guest split, dates and requested villas without a stale quotation',()=>{
 const t=(_:string,en:string)=>en
 const stay=resortEnquiry('2030-01-02','2030-01-05',2,1,3,['V1','V1','unknown'],t)!
 assert.equal(stay.checkInDate,'2030-01-02')
 assert.equal(stay.checkOutDate,'2030-01-05')
 assert.equal(stay.guests,3)
 assert.equal(stay.unitName,'V1')
 assert.match(stay.detail,/Adults · 2 · Children · 1 · Bedrooms · 3 · Villas · V1/)
 assert.doesNotMatch(stay.detail,/THB|unknown/)
 assert.equal(resortEnquiry('2030-01-05','2030-01-02',2,1,3,[],t),undefined)
 const group=resortEnquiry('2030-01-02','2030-01-05',101,5,0,[],t)!
 assert.equal(group.guests,undefined)
 assert.match(group.detail,/Adults · 101 · Children · 5/)
})

import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {GuideContact, GuideRequest} from '../src/components/BangGuide'
import {homes} from '../src/data/bangGuide'

test('guest sees the same fallback dates, villa and party in review and WhatsApp',()=>{
 const item=homes.find(h=>h.id==='layantara-villa-resort')!
 const value={authenticated:false,signIn:async()=>{},send:async()=>{}}
 const params=resortEnquiry('2030-01-02','2030-01-05',2,1,3,['V1'],ru=>ru)!
 const html=renderToStaticMarkup(createElement(GuideContact.Provider,{value},
   createElement(GuideRequest,{item,intent:'rent',resortEnquiry:params})))
 assert.ok(html.includes(params.detail))
 const url=html.match(/href="(https:\/\/wa\.me\/[^"]+)"/)?.[1]
 assert.ok(url && new URL(url).searchParams.get('text')?.includes(params.detail))
})

import {resortThread,manualConversation,protectedThread} from '../src/domain/guestThread'
import {eligibleIntake} from '../server/resortInbox'

test('only quoted stays require the resort workflow, manual resort requests reach the regular CRM queue',()=>{
 const row={id:'enq_'+'a'.repeat(40),userId:'guest',destinationId:'phuket',propertyId:'layantara-villa-resort',
  enquiryType:'booking_inquiry' as const,subjectTitle:'Stay',message:'Details',status:'new' as const}
 assert.equal(resortThread(row),true)
 assert.equal(protectedThread(row),true)
 assert.equal(manualConversation(row),false)
 assert.equal(eligibleIntake(row),false)
 const manual={...row,id:'enq_'+'b'.repeat(64)}
 assert.equal(resortThread(manual),false)
 assert.equal(protectedThread(manual),false)
 assert.equal(manualConversation(manual),true)
 assert.equal(eligibleIntake(manual),true)
})
