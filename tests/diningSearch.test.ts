import {test} from 'node:test'
import assert from 'node:assert/strict'
import {diningCounts,tableFits} from '../src/domain/diningSearch'
test('restaurant results separate table requests and directory cards',()=>{
 assert.deepEqual(diningCounts(0,5,false),{offers:0,guides:5,total:5})
 assert.equal(diningCounts(2,5,false).total,7)
 assert.equal(diningCounts(2,5,true).total,2)
})
test('restaurant slots filter exact party size and local hour',()=>{
 assert.ok(tableFits(3,3,0,'0'))
 assert.ok(tableFits(5,1,7,''))
 assert.ok(!tableFits(2,3,18,''))
 assert.ok(!tableFits(5,1,19,'18'))
 assert.ok(!tableFits(5,0,19,''))
})
import {waitlistHours} from '../src/domain/diningSearch'
test('waitlist requests cover occupied feasible shifts only and disappear on refresh',()=>{
 const shifts=[{hour:18,capacity:5},{hour:18,capacity:6},{hour:19,capacity:3}]
 assert.deepEqual(waitlistHours(shifts,[],4,''),[18])
 assert.deepEqual(waitlistHours(shifts,[{hour:18,remaining:4}],4,''),[])
 assert.deepEqual(waitlistHours(shifts,[],2,'19'),[19])
 assert.deepEqual(waitlistHours([],[],2,''),[])
 assert.deepEqual(waitlistHours(shifts,[],0,''),[])
})

import {tableHours} from '../src/domain/diningSearch'
test('quick restaurant hours remove duplicates and never combine tables',()=>{
 const slots=[20,16,16,18,18,24].map(hour=>({hour,remaining:hour===18?2:5}))
 assert.deepEqual(tableHours(slots,4),[16,20])
 assert.deepEqual(tableHours(slots,6),[])
 assert.deepEqual(tableHours(slots,1.5),[])
})
