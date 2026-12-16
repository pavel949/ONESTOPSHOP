import test from 'node:test'
import assert from 'node:assert/strict'
import type {Firestore,Transaction} from 'firebase-admin/firestore'
import {marketAvailability} from '../server/marketAvailability'
import {quoteOnlyService} from '../src/domain/serviceCheckout'

function settle(source:string,listing:Record<string,unknown>,status='pending',group='services'){
 const db={collection:(name:string)=>({doc:()=>name})} as unknown as Firestore
 const tx={get:async(path:string)=>{
   const data:Record<string,unknown>|undefined=path===source?{approvalStatus:'approved',...listing}
     :path==='catalogVerticals'?{group,isActive:true}:undefined
   return {exists:!!data,get:(k:string)=>data?.[k],data:()=>data}
 },getAll:async()=>[]} as unknown as Transaction
 const service=group==='services'
 const fields:Record<string,unknown>={providerId:'item',stayId:'item',dateScheduled:'2031-09-20',checkInDate:'2031-09-20',status}
 const order={id:'test',ref:{parent:{id:service?'serviceTickets':'bookings'}},get:(k:string)=>fields[k]} as unknown as FirebaseFirestore.DocumentSnapshot
 return marketAvailability(db,order,tx)
}
test('legacy vehicle settlement rejects new service-day charges without blocking existing work',async()=>{
 const bike={verticalId:'rides',subcategory:'Scooter rental',pricingUnit:'per_day'}
 for(const [source,listing] of [['serviceProviders',{category:'auto_rental'}],['catalogOfferings',bike]] as const){
   assert.equal(quoteOnlyService(listing),true)
   assert.equal(await settle(source,listing),'Vehicle rental requires a quote')
   assert.equal(await settle(source,listing,'accepted'),null)
 }
 assert.equal(await settle('catalogOfferings',bike,'pending','mobility'),null)
 assert.equal(await settle('serviceProviders',{category:'cleaning'}),null)
 assert.equal(await settle('serviceProviders',{category:'transfer'}),null)
 assert.equal(await settle('charters',{category:'car'},'pending','fleet'),null)
})
