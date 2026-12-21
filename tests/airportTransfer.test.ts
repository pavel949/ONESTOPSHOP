import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transferQuote,estimateTransfer,loadTransferTerms,forgetTransferTerms} from '../server/airportTransfer'
import {readTransferTerms,guestFare} from '../src/domain/transferTerms'
import {transferTermsFixture as terms} from './fixtures/transferTerms'
const quote=(...a:[number,boolean,number,number,string,boolean])=>transferQuote(terms,...a)

test('13 zones × 2 vehicles use the stored markup and a missing van net stays on request',()=>{
 terms.zones.forEach((pair,i)=>(['sedan','van'] as const).forEach((kind,j)=>{
  const net=pair[kind]
  assert.equal(quote(i,!!j,j?8:3,0,'12:00',false)!.price?.min??null,net===null?null:guestFare(terms,net))
 }))
 assert.equal(quote(0,false,3,0,'12:00',false)!.price?.min,500)
 assert.equal(quote(12,true,8,0,'12:00',false)!.price?.min,1350)
 assert.equal(guestFare({markupPercent:40},333),467)
})
test('overnight returns, capacity and seats',()=>{
 for(const time of ['22:00','00:00','05:59']){
 assert.equal(quote(1,true,4,0,time,true)?.price?.min,4000)
 assert.equal(quote(1,false,3,0,time,true)?.price?.min,2500)
 assert.equal(quote(1,false,3,0,time,false)?.price?.min,550)
 }
 assert.deepEqual(quote(0,false,3,2,'06:00',true)?.price,{base:500,min:750,max:900})
 assert.equal(quote(0,false,4,0,'21:59',true),undefined)
 assert.equal(quote(0,true,9,0,'12:00',true),undefined)
 assert.equal(transferQuote({...terms,childSeatNet:null},0,false,3,1,'12:00',false)?.price,null)
 assert.equal(transferQuote({...terms,childSeatNet:null},0,false,3,0,'12:00',false)?.price?.min,500)
})

test('public quotes accept exact input types, disclose no net price and ignore supplied totals',()=>{
 const req={zone:0,van:false,people:3,seats:0,time:'21:59',returning:true}
 const estimate=estimateTransfer({...req,total:1},terms)
 assert.deepEqual(estimate,{night:false,price:{base:500,min:500,max:500}})
 assert.ok(!/400|supplier|markup/.test(JSON.stringify(estimate)))
 for(const bad of [{van:'false'},{people:0},{seats:4},{time:['14:30']},{zone:13},{returning:1}])assert.equal(estimateTransfer({...req,...bad},terms),undefined)
})
test('no stored terms means every quote is on request, never a built-in price',()=>{
 const req={zone:0,van:false,people:3,seats:0,time:'12:00',returning:false}
 assert.deepEqual(estimateTransfer(req),{night:false,price:null})
 assert.deepEqual(estimateTransfer({...req,bags:2}),{night:false,price:null})
})

import {arrivalDraft} from '../src/domain/arrivalTransfer'
test('arrival cross-sell excludes cancelled, past, oversized and invalid stays in Phuket time',()=>{
 const now=new Date('2030-01-01T18:00:00Z')
 assert.equal(arrivalDraft('confirmed','2030-01-02',5,now)?.people,5)
 assert.equal(arrivalDraft('confirmed','2030-01-01',2,now),undefined)
 assert.equal(arrivalDraft('confirmed','2030-02-30',2,now),undefined)
 assert.equal(arrivalDraft('confirmed','2030-01-03',9,now),undefined)
 assert.equal(arrivalDraft('cancelled','2030-01-03',2,now),undefined)
})

import {secondLeg,roundTripPrice} from '../src/domain/airportTransfer'
test('return leg reverses direction, applies night rule only to airport returns and totals both seat ranges',()=>{
 const first={zone:0,van:false,people:2,seats:1,time:'12:00',returning:false}
 const late=secondLeg(first,'22:00')
 assert.equal(late.returning,true)
 assert.equal(estimateTransfer(late,terms)?.night,true)
 assert.deepEqual(roundTripPrice(estimateTransfer(first,terms),estimateTransfer(late,terms)),{min:3250,max:3400})
 assert.equal(estimateTransfer(secondLeg(late,'23:00'),terms)?.night,false)
 assert.deepEqual(roundTripPrice(estimateTransfer(first,terms),estimateTransfer(secondLeg(first,'06:00'),terms)),{min:1250,max:1400})
 const unknown=estimateTransfer({...first,zone:5,van:true},terms)
 assert.equal(roundTripPrice(unknown,estimateTransfer(late,terms)),null)
 assert.equal(roundTripPrice(estimateTransfer(first,terms),null),null)
})

const tariff={zone:0,van:false,from:'2030-01-01',through:'2030-01-31',net:560,nightNet:1000,maxBags:2}
const input={zone:0,van:false,date:tariff.from,bags:2,people:2,seats:1,time:'12:00',returning:false}
const dated=(rows:unknown[])=>readTransferTerms({...terms,tariffs:rows})
test('dated register applies the correct season per leg, includes seats and respects baggage limits',()=>{
 const config=dated([tariff,{...tariff,from:'2030-02-01',through:'2030-02-28',net:760,nightNet:null}])
 assert.deepEqual(estimateTransfer(input,config),{night:false,price:{base:700,min:825,max:900}})
 assert.equal(estimateTransfer({...input,date:tariff.through,time:'22:00',returning:true},config)?.price?.base,1250)
 assert.equal(estimateTransfer({...input,date:'2030-02-01'},config)?.price?.base,950)
 for(const change of [{date:'2030-02-01',time:'22:00',returning:true},{van:true},{date:'2030-03-01'},{date:''},{bags:3},{bags:'16+'}]){
  assert.equal(estimateTransfer({...input,...change},config)?.price,null)
 }
 for(const change of [{date:'2030-02-29'},{bags:'3'},{bags:-1},{bags:0.5}])assert.equal(estimateTransfer({...input,...change},config),undefined)
})
test('invalid terms are refused before saving and never quote',async()=>{
 const broken:unknown[]=[
  undefined,{},{...terms,supplier:' '},{...terms,verifiedAt:'2030-02-30'},{...terms,markupPercent:12.5},{...terms,markupPercent:-1},
  {...terms,zones:terms.zones.slice(1)},{...terms,zones:[...terms.zones.slice(1),{sedan:0,van:null}]},
  {...terms,nightNet:{sedan:2000}},{...terms,childSeatNet:{min:300,max:200}},
  {...terms,tariffs:[tariff,tariff]},{...terms,tariffs:[{...tariff,net:-1}]},{...terms,tariffs:[{...tariff,through:'2030-01-00'}]},
 ]
 for(const value of broken)assert.throws(()=>readTransferTerms(value))
 assert.deepEqual(readTransferTerms(terms),terms)
 const db=(data:unknown)=>({collection:()=>({doc:()=>({get:async()=>({exists:data!==undefined,get:()=>data})})})}) as never
 for(const value of [undefined,{...terms,markupPercent:'25'}]){
  forgetTransferTerms()
  assert.equal(await loadTransferTerms(db(value)),undefined)
 }
 forgetTransferTerms()
 assert.deepEqual(await loadTransferTerms(db(terms),1000),terms)
 assert.deepEqual(await loadTransferTerms(db(undefined),30000),terms,'cached for a minute')
 assert.equal(await loadTransferTerms(db(undefined),70000),undefined)
 forgetTransferTerms()
})

import {validTransferSchedule} from '../src/domain/airportTransfer'
test('Phuket pickup expires during checkout and impossible restored return dates fail closed',()=>{
 const now=Date.parse('2028-02-28T17:00:00Z')
 const valid=(date:string,time:string)=>validTransferSchedule('2028-02-29','00:01',{date,time},now)
 assert.equal(valid('2028-02-29','00:02'),true)
 assert.equal(valid('2028-02-29','00:01'),false)
 assert.equal(valid('2028-02-30','11:00'),false)
 assert.equal(valid('2028-03-01','24:00'),false)
 assert.equal(validTransferSchedule('2028-02-29','00:01',undefined,now+60000),false)
 assert.equal(validTransferSchedule('invalid','00:01',undefined,now),false)
})

import {transferFeeRange,sameTransferTerms} from '../src/domain/airportTransfer'
test('U02 reconciles supplements per leg and requires review if unchanged totals conceal a new base',()=>{
 const config=dated([tariff])
 const first=estimateTransfer({...input,seats:2},config)!
 const late=estimateTransfer({...input,seats:2,returning:true,time:'22:00'},config)!
 assert.deepEqual(transferFeeRange(first.price!),{min:250,max:400})
 assert.deepEqual(transferFeeRange(late.price!),{min:250,max:400})
 assert.deepEqual(roundTripPrice(first,late),{min:2450,max:2750})
 assert.equal(sameTransferTerms(first,{...first,price:{...first.price!,base:701}}),false)
 assert.equal(sameTransferTerms(first,first),true)
 assert.throws(()=>transferFeeRange({base:800,min:799,max:900}))
 assert.throws(()=>transferFeeRange({base:NaN,min:799,max:900}))
})

import {transferEnquiryFields,revalidateTransfer,type ReviewedTransfer} from '../src/domain/airportTransfer'
test('final transfer enquiry retains both legs and rechecks current fare, bags, party and pickup time',async()=>{
 const outbound={zone:2,people:3,van:false,returning:false,date:'2032-01-02',time:'10:00',seats:1,bags:2}
 const back={...outbound,date:'2032-01-03',time:'12:00',returning:true}
 const review:ReviewedTransfer={outbound,quote:estimateTransfer(outbound,terms)!,inbound:{leg:back,quote:estimateTransfer(back,terms)!}}
 const before=()=>Date.parse('2032-01-02T02:59:59Z')
 const current=async (leg:typeof review.outbound)=>estimateTransfer(leg,terms)!
 assert.deepEqual(transferEnquiryFields(review),{guests:3,checkInDate:outbound.date,checkOutDate:back.date})
 assert.equal(await revalidateTransfer(review,current,before),true)
 assert.equal(await revalidateTransfer(review,async leg=>leg.returning?{night:false,price:null}:current(leg),before),false)
 assert.equal(await revalidateTransfer(review,async()=>{throw Error('offline')},before),false)
 assert.equal(await revalidateTransfer({...review,inbound:{leg:{...back,people:2},quote:null}},current,before),false)
 let elapsed=0
 assert.equal(await revalidateTransfer(review,current,()=>before()+1000*elapsed++),false)
 const sameDay={...review,inbound:{leg:{...back,date:outbound.date},quote:null}}
 assert.deepEqual(transferEnquiryFields(sameDay),{guests:3,checkInDate:outbound.date})
 assert.equal(await revalidateTransfer({outbound,quote:null},async()=>{throw Error()},before),true)
})
