import {test} from 'node:test'
import assert from 'node:assert/strict'
import {acceptsShift,toggleShift,validShifts} from '../src/domain/diningShifts'
test('one-off restaurant closures preserve other shifts, dates and existing schedule',()=>{
 const original={hours:[12,18,19]}
 const day='2032-02-29'
 const changed={...original,closedShifts:toggleShift(original,day,18)}
 assert.ok(validShifts(changed.closedShifts))
 assert.ok(!acceptsShift(changed,day,18))
 assert.ok(!acceptsShift(changed,day,21))
 assert.ok(acceptsShift(changed,day,19))
 assert.ok(acceptsShift(changed,'2032-03-01',18))
 assert.ok(acceptsShift(original,day,18))
 assert.deepEqual(toggleShift(changed,day,18),{})
})
test('reject malformed dates and ambiguous shift closures',()=>{
 for(const value of [null,[],{'2031-02-29':[1]},{'2030-01-01':[24]},{'2030-01-01':[1,1]},{'2030-01-01':['3']}]){
  assert.equal(validShifts(value),false)
 }
})
