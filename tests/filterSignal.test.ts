import {test} from 'node:test'
import assert from 'node:assert/strict'
import {filterSignal} from '../src/domain/filterSignal'
import {shopFor} from '../src/domain/storefrontSignals'
import {marketParams} from '../src/domain/marketHubs'
const p=(s:string)=>new URLSearchParams(s)
test('filters send fixed action and count, never dates, addresses, arbitrary keys or party values',()=>{
 const keys=['q','date','party']
 const next=p('q=private@example.com&date=2031-02-01&party=5&phone=123')
 assert.deepEqual(filterSignal(p(''),next,keys),{kind:'search',value:3})
 assert.deepEqual(filterSignal(next,p(''),keys),{kind:'clear',value:0})
 assert.equal(filterSignal(next,next,keys),undefined)
 assert.equal(filterSignal(p(''),p('phone=123'),keys),undefined)
})
test('canonical storefront attribution without legacy query parameters',()=>{
 assert.ok(shopFor(marketParams('/phuket/experiences/yachts','')))
})
