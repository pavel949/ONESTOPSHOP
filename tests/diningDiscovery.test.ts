import test from 'node:test'
import assert from 'node:assert/strict'
import {anyDining,fitsDining,priceBand,liveVenue,readDining} from '../src/domain/diningDiscovery'
test('Restaurant search combines alternatives with location and per-person budget',()=>{
 const v=liveVenue({customAttributes:{cuisine:'Thai, Italian'},area:'Laguna',pricingUnit:'per_person',priceAmount:20} as any,35)
 const filters=readDining(JSON.stringify({cuisine:['Italian','French','Italian'],place:['Laguna'],budget:['mid']}))
 assert.equal(filters.cuisine.length,2)
 assert.ok(fitsDining(v,filters))
 assert.ok(!fitsDining(v,{...filters,place:['Rawai']}))
 assert.ok(!fitsDining(v,{...filters,budget:['low']}))
 assert.deepEqual(readDining('bad'),anyDining)
})
test('Table fees and missing prices do not imply a cheap meal',()=>{
 assert.deepEqual([0,500,1000,2000,2001].map(priceBand),['ask','low','mid','high','premium'])
 assert.deepEqual(liveVenue({pricingUnit:'per_table',priceAmount:1} as any,35).budget,['ask'])
})
