import test from 'node:test'
import assert from 'node:assert/strict'
import {readDraft} from '../src/domain/resortDraft'
const draft={from:'2030-02-01',until:'2030-02-06',created:12345,beds:2,adults:3,children:1,
 selected:[{code:'V1',total:null},{code:'V7',total:12345,fit:'fits'}],
 allocation:[{code:'V1',adults:2,children:1},{code:'V7',adults:1,children:0}]}
const read=(data:object,now=12346)=>readDraft(JSON.stringify({...draft,...data}),draft.from,now)
test('sign-in draft is short lived and strips personal fields',()=>{
 const value=read({email:'private',secret:'private'})
 assert.deepEqual(value?.allocation,draft.allocation)
 assert.equal(value?.selected[1].total,12345)
 assert.ok(!JSON.stringify(value).includes('private'))
 assert.equal(read({},12345+900000),null)
 assert.equal(read({created:23456}),null)
})
test('reject stale dates, foreign units, inconsistent party and manipulated totals',()=>{
 for(const bad of [{from:'2029-01-01'},{until:'2030-02-30'},{beds:3},{selected:[{code:'invalid',total:null}]},
 {adults:4},{allocation:null},{selected:[{code:'V1',total:-1}]}])assert.equal(read(bad),null)
 assert.equal(readDraft('invalid','2030-02-01'),null)
})
