import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transferQuote as quote,estimateTransfer} from '../server/airportTransfer'
test('13 zones × 2 vehicles with 50% uplift and missing van quote',()=>{
 const prices=[[750,1050],[900,1200],[900,1200],[900,1200],[1050,1350],[900,null],[750,1050],[750,1050],[900,1050],[450,450],[750,1050],[2250,2850],[3000,3900]]
 prices.forEach((pair,i)=>pair.forEach((expected,j)=>assert.equal(quote(i,!!j,j?8:3,0,'12:00',false)!.price?.min??null,expected)))
})
test('overnight returns, capacity and seats',()=>{
 for(const time of ['22:00','00:00','05:59']){
 assert.equal(quote(1,true,4,0,time,true)?.price?.min,6750)
 assert.equal(quote(1,false,3,0,time,true)?.price?.min,4500)
 assert.equal(quote(1,false,3,0,time,false)?.price?.min,900)
 }
 assert.deepEqual(quote(0,false,3,2,'06:00',true)?.price,{base:750,min:1350,max:1650})
 assert.equal(quote(0,false,4,0,'21:59',true),undefined)
 assert.equal(quote(0,true,9,0,'12:00',true),undefined)
})

test('public quotes accept exact input types, disclose no net price and ignore supplied totals',()=>{
 const req={zone:0,van:false,people:3,seats:0,time:'21:59',returning:true}
 assert.deepEqual(estimateTransfer({...req,total:1}),{night:false,price:{base:750,min:750,max:750}})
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
 assert.deepEqual(roundTripPrice(estimateTransfer(first),estimateTransfer(late)),{min:5850,max:6150})
 assert.equal(estimateTransfer(secondLeg(late,'23:00'))?.night,false)
 assert.deepEqual(roundTripPrice(estimateTransfer(first),estimateTransfer(secondLeg(first,'06:00'))),{min:2100,max:2400})
 const unknown=estimateTransfer({...first,zone:5,van:true})
 assert.equal(roundTripPrice(unknown,estimateTransfer(late)),null)
 assert.equal(roundTripPrice(estimateTransfer(first),null),null)
})

import {readTariffs} from '../server/airportTransfer'
const tariff={zone:0,van:false,from:'2030-01-01',through:'2030-01-31',net:555,nightNet:1000,maxBags:2}
const input={zone:0,van:false,date:tariff.from,bags:2,people:2,seats:1,time:'12:00',returning:false}
test('operator registry applies the correct season per leg, includes seats and respects baggage limits',()=>{
 const config=JSON.stringify([tariff,{...tariff,from:'2030-02-01',through:'2030-02-28',net:750,nightNet:null}])
 assert.deepEqual(estimateTransfer(input,config),{night:false,price:{base:833,min:1133,max:1283}})
 assert.equal(estimateTransfer({...input,date:tariff.through,time:'22:00',returning:true},config)?.price?.base,1500)
 assert.equal(estimateTransfer({...input,date:'2030-02-01'},config)?.price?.base,1125)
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
