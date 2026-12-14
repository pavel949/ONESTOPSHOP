import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tourTotal,tourInfo,variants} from '../src/domain/tourPrograms'
const a:any={id:'a',approvalStatus:'approved',ownerId:'x',priceAmount:10.2,capacity:4,pricingUnit:'per_person'}
test('group price uses checkout unit and capacity',()=>{
 assert.equal(tourTotal(a,3),30.6)
 assert.equal(tourTotal({...a,pricingUnit:'per_trip'},4),10.2)
 for(const n of [0,1.5,5])assert.equal(tourTotal(a,n),undefined)
 assert.equal(tourTotal({...a,pricingUnit:'per_day'},2),undefined)
})
test('variants limited to explicitly linked published options from same operator',()=>{
 const v=tourInfo({languages:['en','EN','unknown'],program:' xyz ',cancelHours:-2})
 assert.deepEqual(v,{languages:['EN'],program:'xyz'})
 const b={...a,id:'b'}
 assert.deepEqual(variants(a,[a,b,{...b,ownerId:'y'},{...b,approvalStatus:'pending'},{...b,id:'c'}],{a:v,b:v}),[b])
})
import {childTotal} from '../src/domain/tourPrograms'
test('family totals require a configured rate, age and accompanying adult',()=>{
 const cfg={childUsd:5,maxAge:12}
 assert.equal(childTotal(a,4,2,cfg),30)
 assert.equal(childTotal(a,4,2,{...cfg,childUsd:0}),20)
 for(const invalid of [undefined,{childUsd:2},{childUsd:-1,maxAge:10}])assert.equal(childTotal(a,4,2,invalid),undefined)
 for(const kids of [4,-1,2.5])assert.equal(childTotal(a,4,kids,cfg),undefined)
 assert.equal(childTotal(a,5,2,cfg),undefined)
})
