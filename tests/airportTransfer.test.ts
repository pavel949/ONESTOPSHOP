import {test} from 'node:test'
import assert from 'node:assert/strict'
import {transferQuote as quote} from '../src/domain/airportTransfer'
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
