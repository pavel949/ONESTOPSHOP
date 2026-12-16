import {test} from 'node:test'
import assert from 'node:assert/strict'
import {candidates,partnerDealId,segment} from '../src/domain/partnerQueue'
import type {PartnerAccount} from '../src/types'
const a={id:'1',companyName:'Example',portfolioSummary:'',districtsServed:['A'],track:'property_owner',status:'pending',userId:'x',destinationId:'phuket'} as PartnerAccount
test('pending applications grouped by account, company, region and segment without merging unrelated clients',async()=>{
 const b={...a,id:'2',companyName:' example ',districtsServed:['B']}
 const rows=candidates([a,b,{...a,userId:'y'},{...a,status:'approved'},{...a,portfolioSummary:'[management_company] xx'}])
 assert.equal(rows.length,3)
 assert.deepEqual(rows[0].areas,['A','B'])
 assert.equal(segment(rows[2].row),'management')
 assert.equal(segment({...a,track:'experience_operator'}),'provider')
 const id=await partnerDealId(rows[0].key)
 assert.match(id,/^manual_[a-f0-9]{20}$/)
 assert.equal(await partnerDealId(candidates([b])[0].key),id)
 assert.notEqual(await partnerDealId(rows[1].key),id)
})
