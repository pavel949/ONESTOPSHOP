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
