import test from 'node:test'
import assert from 'node:assert/strict'
import {parseCapacity,partyFit} from '../src/domain/resortCapacity'
const csv='gr2,2030-02-01,2030-02-06,4,4,2,fixture'
const policy=parseCapacity(csv+'\nV1,2030-02-05,2030-02-06,2,2,0,test')
test('capacity respects every night, narrower overrides, missing dates and checkout',()=>{
 const fit=(code:string,end:string,a:number,c:number)=>partyFit(policy,[code],'2030-02-01',end,a,c)
 assert.equal(fit('V1','2030-02-05',2,2),'fits')
 assert.equal(fit('V1','2030-02-06',2,2),'exceeds')
 assert.equal(fit('V7','2030-02-06',3,2),'exceeds')
 assert.equal(fit('V7','2030-02-07',2,0),'review')
 assert.equal(fit('V7','2030-02-06',1,3),'exceeds')
})
test('multi-villa stays need a confirmed allocation and policy provenance',()=>{
 assert.equal(partyFit(policy,['V1','V7'],'2030-02-01','2030-02-06',2,3),'exceeds')
 assert.equal(partyFit(policy,['V1','V7'],'2030-02-01','2030-02-06',2,2),'review')
 assert.throws(()=>parseCapacity(csv+'\n'+csv))
 assert.throws(()=>parseCapacity(csv.replace('fixture','')))
 assert.throws(()=>parseCapacity(csv.replace('gr2','unknown')))
})
import {allocationFit,allocationFor} from '../src/domain/resortCapacity'
test('explicit occupancy per unit cannot be replaced by summed capacity',()=>{
 const codes=['V1','V7']
 const fit=(rows:unknown)=>allocationFit(policy,codes,'2030-02-01','2030-02-06',2,2,rows)
 const valid=[{code:'V7',adults:1,children:2},{code:'V1',adults:1,children:0}]
 assert.equal(fit(valid),'fits')
 assert.deepEqual(allocationFor(codes,valid,2,2)?.map(v=>v.code),codes)
 assert.equal(fit(valid.map(row=>({...row,children:1}))),'exceeds')
 assert.equal(fit(valid.map(row=>({...row,children:0}))),'exceeds')
 assert.equal(fit([valid[0],valid[0]]),'exceeds')
 assert.equal(fit([{...valid[0],adults:2},{...valid[1],adults:0}]),'exceeds')
 assert.equal(allocationFit([],codes,'2030-02-01','2030-02-06',2,2,valid),'review')
})

import {editCapacity} from '../src/domain/resortCapacity'
test('editor and CSV share one validator, adjacent periods allowed and corrections reversible',()=>{
 const draft={key:'gr2',start:'2030-02-06',end:'2030-02-09',people:'3',adults:'3',children:'0',source:'fixture'}
 const added=editCapacity(csv,1,draft)
 assert.equal(parseCapacity(added).length,2)
 assert.equal(editCapacity(added,1,null),csv)
 assert.equal(parseCapacity(editCapacity(added,1,{...draft,people:'2',adults:'2'}))[1].people,2)
 assert.throws(()=>editCapacity(added,1,{...draft,start:'2030-02-05'}))
 assert.throws(()=>editCapacity(added,1,{...draft,source:'a\n'+csv}))
 assert.throws(()=>editCapacity(added,1,{...draft,adults:'4'}))
})
