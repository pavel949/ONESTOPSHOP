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
