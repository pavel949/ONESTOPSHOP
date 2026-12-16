import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transferQuote as quote,estimateTransfer} from '../server/airportTransfer'
test('13 zones × 2 vehicles with 40% uplift and missing van quote',()=>{
 const prices=[[700,980],[840,1120],[840,1120],[840,1120],[980,1260],[840,null],[700,980],[700,980],[840,980],[420,420],[700,980],[2100,2660],[2800,3640]]
 prices.forEach((pair,i)=>pair.forEach((expected,j)=>assert.equal(quote(i,!!j,j?8:3,0,'12:00',false)!.price?.min??null,expected)))
})
test('overnight returns, capacity and seats',()=>{
 for(const time of ['22:00','00:00','05:59']){
 assert.equal(quote(1,true,4,0,time,true)?.price?.min,6300)
 assert.equal(quote(1,false,3,0,time,true)?.price?.min,4200)
 assert.equal(quote(1,false,3,0,time,false)?.price?.min,840)
 }
 assert.deepEqual(quote(0,false,3,2,'06:00',true)?.price,{base:700,min:1260,max:1540})
 assert.equal(quote(0,false,4,0,'21:59',true),undefined)
 assert.equal(quote(0,true,9,0,'12:00',true),undefined)
})

test('public quotes accept exact input types, disclose no net price and ignore supplied totals',()=>{
 const req={zone:0,van:false,people:3,seats:0,time:'21:59',returning:true}
 assert.deepEqual(estimateTransfer({...req,total:1}),{night:false,price:{base:700,min:700,max:700}})
 for(const bad of [{van:'false'},{people:0},{seats:4},{time:['14:30']},{zone:13},{returning:1}])assert.equal(estimateTransfer({...req,...bad}),undefined)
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
 assert.equal(estimateTransfer(late)?.night,true)
 assert.deepEqual(roundTripPrice(estimateTransfer(first),estimateTransfer(late)),{min:5460,max:5740})
 assert.equal(estimateTransfer(secondLeg(late,'23:00'))?.night,false)
 assert.deepEqual(roundTripPrice(estimateTransfer(first),estimateTransfer(secondLeg(first,'06:00'))),{min:1960,max:2240})
 const unknown=estimateTransfer({...first,zone:5,van:true})
 assert.equal(roundTripPrice(unknown,estimateTransfer(late)),null)
 assert.equal(roundTripPrice(estimateTransfer(first),null),null)
})

import {readTariffs} from '../server/airportTransfer'
const tariff={zone:0,van:false,from:'2030-01-01',through:'2030-01-31',net:555,nightNet:1000,maxBags:2}
const input={zone:0,van:false,date:tariff.from,bags:2,people:2,seats:1,time:'12:00',returning:false}
test('operator registry applies the correct season per leg, includes seats and respects baggage limits',()=>{
 const config=JSON.stringify([tariff,{...tariff,from:'2030-02-01',through:'2030-02-28',net:750,nightNet:null}])
 assert.deepEqual(estimateTransfer(input,config),{night:false,price:{base:777,min:1057,max:1197}})
 assert.equal(estimateTransfer({...input,date:tariff.through,time:'22:00',returning:true},config)?.price?.base,1400)
 assert.equal(estimateTransfer({...input,date:'2030-02-01'},config)?.price?.base,1050)
 for(const change of [{date:'2030-02-01',time:'22:00',returning:true},{van:true},{date:'2030-03-01'},{date:''},{bags:3},{bags:'16+'}]){
  assert.equal(estimateTransfer({...input,...change},config)?.price,null)
 }
 for(const change of [{date:'2030-02-29'},{bags:'3'},{bags:-1},{bags:0.5}])assert.equal(estimateTransfer({...input,...change},config),undefined)
})
test('misconfigured registry never silently quotes built-in prices',()=>{
 for(const config of ['','{}','[',JSON.stringify([tariff,tariff]),JSON.stringify([{...tariff,net:-1}]),JSON.stringify([{...tariff,through:'2030-01-00'}])]){
  assert.throws(()=>readTariffs(config))
  assert.deepEqual(estimateTransfer(input,config),{night:false,price:null})
 }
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
 const first=estimateTransfer({...input,seats:2},JSON.stringify([tariff]))!
 const late=estimateTransfer({...input,seats:2,returning:true,time:'22:00'},JSON.stringify([tariff]))!
 assert.deepEqual(transferFeeRange(first.price!),{min:560,max:840})
 assert.deepEqual(transferFeeRange(late.price!),{min:560,max:840})
 assert.deepEqual(roundTripPrice(first,late),{min:3297,max:3857})
 assert.equal(sameTransferTerms(first,{...first,price:{...first.price!,base:778}}),false)
 assert.equal(sameTransferTerms(first,first),true)
 assert.throws(()=>transferFeeRange({base:800,min:799,max:900}))
 assert.throws(()=>transferFeeRange({base:NaN,min:799,max:900}))
})

import {transferEnquiryFields,revalidateTransfer,type ReviewedTransfer} from '../src/domain/airportTransfer'
test('final transfer enquiry retains both legs and rechecks current fare, bags, party and pickup time',async()=>{
 const outbound={zone:2,people:3,van:false,returning:false,date:'2032-01-02',time:'10:00',seats:1,bags:2}
 const back={...outbound,date:'2032-01-03',time:'12:00',returning:true}
 const review:ReviewedTransfer={outbound,quote:estimateTransfer(outbound)!,inbound:{leg:back,quote:estimateTransfer(back)!}}
 const before=()=>Date.parse('2032-01-02T02:59:59Z')
 const current=async (leg:typeof review.outbound)=>estimateTransfer(leg)!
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
