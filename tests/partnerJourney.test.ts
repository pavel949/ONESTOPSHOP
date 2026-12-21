import test from 'node:test'
import assert from 'node:assert/strict'
import type {PartnerAccount} from '../src/types'
import {revisionFields,firstListing,assignmentReview,samePublicationScope} from '../src/domain/partnerJourney'
const account:PartnerAccount={id:'contract1',userId:'alice',destinationId:'phuket',companyName:'Company',contactName:'Applicant',email:'a@example.test',phone:'00000000',track:'property_owner',status:'rejected',calendarPreference:'partner_external',portfolioSummary:'Project',districtsServed:['Kamala','Kamala','Unknown'],unitOrServiceCount:3,verificationTier:'pending_review',adminNotes:'Private review'}
for(const path of ['property_owner','management_company','service_provider','experience_operator'] as const){
  test(path+' corrections retain scope, omit notes and prevent concurrent reapplication',()=>{
    const acc={...account,track:path==='management_company'?'property_owner' as const:path,portfolioSummary:path==='management_company'?'[management_company] Project':'Project'}
    const fields=revisionFields(acc,[acc],['Kamala'])
    assert.equal(fields?.path,path)
    assert.deepEqual(fields?.districts,['Kamala'])
    assert.equal(fields?.summary,'Project')
    assert.ok(!JSON.stringify(fields).includes(account.adminNotes!))
    for(const status of ['pending','approved','suspended'] as const)
      assert.equal(revisionFields(acc,[acc,{...acc,id:'other',status}],['Kamala']),undefined)
  })
}
test('first listing requires a contract link and both timestamps, no fabricated zero',()=>{
  const timestamp=(ms:number)=>({toMillis:()=>ms})
  const acc={...account,status:'approved' as const,createdAt:timestamp(100)}
  const listing={key:'s:abc',ownerId:'alice',partnerId:'contract1',approvalStatus:'approved',createdAt:timestamp(120100)}
  const others=[{...listing,partnerId:'other'},{...listing,partnerId:undefined},{...listing,ownerId:'bob'}]
  assert.deepEqual(firstListing(acc,[listing,...others]),{linked:1,live:1,pending:0,unlinked:1,minutes:2})
  for(const createdAt of [undefined,timestamp(99)])assert.equal(firstListing(acc,[{...listing,createdAt}]).minutes,undefined)
})
test('cross-owner transfers require explicit review and stale assignments fail closed',()=>{
  const own={key:'s:one',ownerId:'alice'}
  assert.equal(assignmentReview(account,[own],[own.key])[0].transfer,false)
  assert.equal(assignmentReview(account,[{...own,ownerId:'bob'}],[own.key])[0].transfer,true)
  for(const rows of [[],[{...own,partnerId:'other'}],[{key:own.key}]])assert.throws(()=>assignmentReview(account,rows,[own.key]))
  assert.throws(()=>assignmentReview(account,[own],[own.key,own.key]))
})
test('bulk withdrawal stays inside one agreement, owner and destination',()=>{
  const scope={ownerId:'alice',partnerId:'contract1',destinationId:'phuket'}
  assert.ok(samePublicationScope(scope,scope))
  for(const patch of [{ownerId:'other'},{destinationId:'bali'},{partnerId:'other'},{partnerId:undefined}])
    assert.ok(!samePublicationScope(scope,{...scope,...patch}))
})
