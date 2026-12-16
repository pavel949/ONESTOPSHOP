import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkHandoff,expired,handoffLabel,blankHandoff} from '../src/domain/supplierHandoff'
test('manual supplier handoff validates details and inclusive expiry',()=>{
 const h={...blankHandoff,supplier:'test',details:'called',expires:'2030-03-01'}
 checkHandoff(h)
 assert.equal(expired(h,h.expires),false)
 assert.match(handoffLabel(h,'2030-03-02'),/Истекло/)
 assert.throws(()=>checkHandoff({...h,expires:'2030-02-30'}))
 assert.throws(()=>checkHandoff({...h,details:' '}))
})
