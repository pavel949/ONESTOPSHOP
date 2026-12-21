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
import {partnerIdentity,checkPartnerLink} from '../src/domain/partnerQueue'
test('verified partner identity wins and cross-account or cross-region opportunities cannot be opened',()=>{
 const input={...a,contactName:'Pending'}
 const result=partnerIdentity([input,{...input,status:'approved',contactName:'Verified'},input,{...input,userId:'z',destinationId:'bangkok'}],'phuket')
 assert.equal(result.size,1)
 assert.equal(result.get('x')?.contactName,'Verified')
 const d={userId:'x',destinationId:'phuket',contactId:'u_x'}
 checkPartnerLink(input,d)
 for(const change of [{userId:'z'},{destinationId:'bangkok'},{contactId:'m_x'}])assert.throws(()=>checkPartnerLink(input,{...d,...change}))
})

import {partnerKey,partnerCapability,reviewRevision,verifyDecision} from '../src/domain/partnerQueue'
test('owner, manager, service and tour capabilities retain distinct partner deals for one company',async()=>{
 const accounts:PartnerAccount[]=[a,{...a,track:'service_provider'},{...a,track:'experience_operator'},{...a,portfolioSummary:'[management_company] 12 units'}]
 const rows=candidates(accounts)
 assert.equal(rows.length,4)
 assert.equal(new Set(await Promise.all(rows.map(row=>partnerDealId(row.key)))).size,4)
 assert.equal(partnerKey(a),partnerKey({...a,companyName:'  Ｅxample  '}))
 assert.equal(partnerCapability(accounts[3]),'management_company')
})
test('a reviewed application cannot be rejected, revived or overwritten by a stale operator',()=>{
 const first={...a,updatedAt:{seconds:12,nanoseconds:1}}
 const second={...first,updatedAt:{seconds:12,nanoseconds:2}}
 const expected=reviewRevision(first)
 verifyDecision(first,'approved',expected)
 assert.throws(()=>verifyDecision(second,'approved',expected),/stale/)
 assert.throws(()=>verifyDecision({...first,status:'approved'},'rejected'))
 assert.throws(()=>verifyDecision({...first,status:'rejected'},'approved'))
 assert.throws(()=>verifyDecision({...first,status:'suspended'},'approved'))
})
