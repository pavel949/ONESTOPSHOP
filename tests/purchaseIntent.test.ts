import { test } from 'node:test'
import assert from 'node:assert/strict'
import {purchaseIntent,samePurchase} from '../src/domain/purchaseIntent'
import {watchPurchase} from '../src/domain/buyerSnapshot'
import type {PropertyComplex} from '../src/types'

const request={
  complex:{id:'tower',ownerId:'supplier',destinationId:'phuket'} as PropertyComplex,
  userId:'buyer',dealMode:'buy_assignment' as const,unitId:'u1',unitName:'Unit 1',salePrice:250000,
  notes:'Personal information must not appear in the document ID'
}
test('one stable purchase pair survives same-session retries and separates material quote changes',async()=>{
 const a=await purchaseIntent(request)
 assert.match(a.inquiryId,/^pinq_[a-f0-9]{64}$/)
 assert.equal(a.dealId,'deal_'+a.inquiryId)
 assert.equal((await purchaseIntent(request)).dealId,a.dealId)
 a.complete()
 assert.equal((await purchaseIntent(request)).inquiryId,a.inquiryId)
 for(const change of [{salePrice:240000},{unitId:'u2'},{userId:'other'},{dealMode:'buy_new' as const},{notes:'new request'}]){
   assert.notEqual((await purchaseIntent({...request,...change})).dealId,a.dealId)
 }
})
test('retry success requires both matching server records even after a manager reply',()=>{
 const id='pinq_test'
 const inquiry={id,propertyId:'tower',propertyOwnerId:'supplier',customBudget:250000,userId:'buyer',destinationId:'phuket',status:'replied'}
 const deal={id:'deal_'+id,projectId:'tower',ownerId:'supplier',destinationId:'phuket',userId:'buyer',inquiryId:id,unitId:'u1',dealMode:'buy_assignment'}
 assert.equal(samePurchase(request,id,inquiry,deal),true)
 assert.equal(samePurchase(request,id,inquiry),false)
 assert.equal(samePurchase(request,id,undefined,deal),false)
 for(const change of [{unitId:'u2'},{userId:'another'},{dealMode:'buy_new'},{projectId:'other'},{inquiryId:'different'}]){
   assert.equal(samePurchase(request,id,inquiry,{...deal,...change}),false)
 }
 assert.equal(samePurchase(request,id,{...inquiry,customBudget:1},deal),false)
})
test('buyer room ignores late reads and failed requests after switching deals',async()=>{
 const events:string[]=[]
 const stopA=watchPurchase(async()=>'old documents',s=>events.push(s),()=>events.push('error A'))
 stopA()
 const stopB=watchPurchase(async()=>{throw Error()},()=>{},()=>events.push('error B'))
 stopB()
 watchPurchase(async()=>'selected only',s=>events.push(s),()=>{})
 await new Promise<void>(resolve=>setTimeout(resolve,0))
 assert.deepEqual(events,['selected only'])
})

import {supportsProjectIntent} from '../src/domain/projectIntent'
import type {PropertyUnit} from '../src/types'
test('mixed projects require explicit unit sale mode, independently of valid nightly rental',()=>{
 const p={...request.complex,dealModes:['buy_new','buy_assignment','rent_short']} as PropertyComplex
 const unit={propertyId:p.id,id:'u1',pricePerNight:90,pricePerMonth:400,salePrice:200000} as PropertyUnit
 assert.equal(supportsProjectIntent(p,unit,'buy'),false)
 assert.equal(supportsProjectIntent(p,unit,'buy',{saleKinds:{u1:'buy_assignment'}}),true)
 assert.equal(supportsProjectIntent(p,unit,'buy',{saleKinds:{u1:'buy_resale'}}),false)
 assert.equal(supportsProjectIntent(p,unit,'rent_short'),true)
 assert.equal(supportsProjectIntent(p,unit,'rent_long'),false)
})

import {saleReference} from '../src/domain/projectIntent'
test('legal panel uses one available and classified unit for both area and price',()=>{
 const p={...request.complex,dealModes:['buy_new','buy_resale']} as PropertyComplex
 const unit={propertyId:p.id,id:'a',salePrice:120,areaSqm:48,availabilityStatus:'available',availableCount:1} as PropertyUnit
 assert.equal(saleReference(p,[unit]),undefined)
 assert.equal(saleReference(p,[{...unit,id:'b',salePrice:100,availabilityStatus:'sold'},{...unit,id:'c',salePrice:90},unit],{saleKinds:{a:'buy_new',b:'buy_resale'}}),unit)
})
