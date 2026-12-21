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

import {firstTableHour,tableStillOpen} from '../src/domain/diningSearch'
test('Phuket restaurant hour expires exactly at local start and rolls over at midnight',()=>{
 const date='2031-02-12'
 assert.equal(firstTableHour('phuket',date,new Date('2031-02-12T10:59:59Z')),18)
 assert.equal(firstTableHour('phuket',date,new Date('2031-02-12T11:00:00Z')),19)
 assert.equal(firstTableHour('phuket',date,new Date('2031-02-12T17:00:00Z')),24)
 assert.equal(firstTableHour('phuket','2031-02-13',new Date('2031-02-12T16:59:00Z')),0)
})
test('fresh seating must still match the selected table, hour, guests and schedule',()=>{
 const selected={hour:18,remaining:5,resourceId:'terrace'}
 const check=(slots:typeof selected[],version=2,time='10:59:59')=>tableStillOpen({slots,version},2,selected,4,'phuket','2031-02-12',new Date('2031-02-12T'+time+'Z'))
 assert.ok(check([{...selected,remaining:4}]))
 assert.ok(!check([selected],3))
 assert.ok(!check([selected],2,'11:00:00'))
 assert.ok(!check([]))
 assert.ok(!check([{...selected,remaining:3},{...selected,resourceId:'inside'},{...selected,hour:19}]))
 assert.ok(!tableFits(120,101,18,''))
})
