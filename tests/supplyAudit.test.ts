import assert from 'node:assert/strict'
import test from 'node:test'
import {offerReviewAction,supplyAudit,type AuditedListing,type SupplyInput} from '../src/domain/supplyAudit'
test('Coverage separates approval from inventory, scopes regions, deduplicates listings and owners',()=>{
 const base={id:'a',ownerId:'p',area:'Kata',destinationId:'phuket',approvalStatus:'approved',verticalId:'tour'}
 const data={destinationId:'phuket',catalogVerticals:[{id:'tour',isActive:true},{id:'closed',isActive:false}],
 catalogOfferings:[base,base,{...base,id:'b'},{...base,id:'c',area:'Patong',approvalStatus:'pending'},{...base,id:'d',destinationId:'bali'},{...base,id:'e',verticalId:'closed'}],
 propertyComplexes:[{...base,dealModes:['rent_short','rent_long','buy_resale']}],providers:[],charters:[]} as unknown as SupplyInput
 const {rows}=supplyAudit(data)
 assert.deepEqual(rows.find(r=>r.key==='catalog:tour'),{key:'catalog:tour',approved:2,pending:1,owners:1,unassigned:0})
 assert.equal(rows.some(r=>r.key==='catalog:closed'),false)
 assert.deepEqual(rows.filter(r=>r.key.startsWith('housing:')).map(r=>r.approved),[1,1])
 assert.equal(supplyAudit(data,'Kata').rows.find(r=>r.key==='catalog:tour')?.pending,0)
})
import {DEMO_DOCUMENT_IDS} from '../src/data/demoIds'
test('Exclude seed documents and flag broken partner agreements without double counting',()=>{
 const base={ownerId:'host',destinationId:'phuket',approvalStatus:'approved',category:'transfer'}
 const providers=[{...base,id:DEMO_DOCUMENT_IDS.serviceProviders[0]},...['approved','suspended','missing','foreign'].map(id=>({...base,id,partnerId:id}))]
 const partnerAccounts=['approved','suspended','foreign'].map(id=>({id,track:'service_provider',userId:id==='foreign'?'else':'host',status:id==='suspended'?id:'approved',destinationId:'phuket'}))
 const data={destinationId:'phuket',providers,partnerAccounts,propertyComplexes:[],catalogVerticals:[],catalogOfferings:[],charters:[]} as unknown as SupplyInput
 const audit=supplyAudit(data)
 assert.equal(audit.rows.find(r=>r.key==='service:transfer')?.approved,1)
 assert.deepEqual(audit.review.get('service:transfer')?.map(r=>r.reason),['inactive','unknown','mismatch'])
 assert.equal(audit.rows.find(r=>r.key==='service:tax')?.approved,0)
})

test('quality issues are scoped to approved inventory and distinguish price on request from invalid amounts',()=>{
 const row={id:'q',ownerId:'host',approvalStatus:'approved',title:'Example',image:'/x.jpg',destinationId:'phuket'}
 const data={destinationId:'phuket',catalogVerticals:[],catalogOfferings:[],providers:[],
   charters:[{...row,category:'yacht',capacity:0,pricePerDay:-1}],
   propertyComplexes:[{...row,dealModes:['rent_short','buy_assignment'],minPricePerNight:10,minSalePrice:0,handoverConfirmed:true},
    {...row,id:'pending',approvalStatus:'pending',dealModes:['rent_short']}]} as unknown as SupplyInput
 const {quality}=supplyAudit(data)
 assert.deepEqual(quality.get('fleet:yacht')?.[0].problems,['capacity','amount'])
 assert.deepEqual(quality.get('housing:sale')?.[0],{id:'q',source:'properties',title:'Example',problems:['assignment','onRequest']})
 assert.equal(quality.has('housing:rent'),false)
})

import {Timestamp} from 'firebase/firestore'
import {evidenceId,evidenceProblems,unchangedEvidence,validEvidence,type EvidenceRecord} from '../src/domain/supplyEvidence'
test('audit keeps pending, missing photos, broken agreements and same-user wrong capabilities visible',()=>{
 const row={id:'x',ownerId:'host',destinationId:'phuket',approvalStatus:'approved',partnerId:'operator',
   category:'cleaning',name:'Service',priceAmount:400}
 const data={destinationId:'phuket',catalogVerticals:[],catalogOfferings:[],propertyComplexes:[],charters:[],
   providers:[row,{...row,id:'y',approvalStatus:'pending',partnerId:'missing'}],partnerAccounts:[
     {id:'operator',track:'experience_operator',status:'approved',userId:'host',destinationId:'phuket'},
   ]} as unknown as SupplyInput
 const {listings,rows,quality}=supplyAudit(data)
 assert.deepEqual(listings.map(x=>[x.link,x.problems]),[['mismatch',['image']],['unknown',['image']]])
 assert.equal(rows.find(r=>r.key==='service:cleaning')?.approved,0)
 assert.deepEqual(quality.get('service:cleaning')?.[0].problems,['image'])
})
test('review dates follow local day, expiry is inclusive, owner, listing changes and sale need fresh evidence',()=>{
 const updatedAt=Timestamp.fromMillis(10000)
 const data={destinationId:'phuket',catalogVerticals:[],catalogOfferings:[],providers:[],charters:[],
   propertyComplexes:[{id:'u1',title:'Studio',ownerId:'host',destinationId:'phuket',approvalStatus:'approved',
     dealModes:['rent_short','buy_resale'],updatedAt}]} as unknown as SupplyInput
 const [rent,sale]=supplyAudit(data).listings.map(l=>l.scope)
 assert.notEqual(evidenceId(rent),evidenceId(sale))
 const record:EvidenceRecord={...rent,sourceRef:'Price A',responsible:'Case manager',verifiedOn:'2026-01-12',reviewBy:'2026-02-10',
   permission:'confirmed',permissionRef:'Letter A',validUntil:'2026-02-09',editor:'tester',rev:1,event:'event',updated:updatedAt}
 const today='2026-02-09'
 assert.equal(unchangedEvidence(rent,record,{...record,sourceRef:'  Price A '}),true)
 assert.equal(unchangedEvidence(rent,record,{...record,permission:'revoked'}),false)
 assert.equal(unchangedEvidence(sale,record,record),false)
 assert.deepEqual(evidenceProblems(rent,undefined,today),['missing'])
 assert.deepEqual(evidenceProblems(rent,record,today),[])
 for (const scope of [sale,{...rent,ownerId:'other'},{...rent,partnerId:'other'},{...rent,listingUpdatedAt:Timestamp.fromMillis(10001)}])
   assert.deepEqual(evidenceProblems(scope,record,today),['changed'])
 assert.deepEqual(evidenceProblems(rent,record,'2026-02-10'),['due','expired'])
 assert.deepEqual(evidenceProblems(rent,{...record,permission:'revoked'},today),['revoked'])
 assert.deepEqual(evidenceProblems(rent,{...record,permission:'unknown',permissionRef:''},today),['unknown'])
 for(const patch of [{sourceRef:' '},{responsible:' '},{permissionRef:''},{verifiedOn:'2026-02-10'},{reviewBy:'2026-02-30'},{validUntil:'2026-02-29'}])
   assert.equal(validEvidence({...record,...patch},today),false)
})


test('supplier triage never treats a price or approval as verified instant booking',()=>{
 const offer:AuditedListing={
   key:'service:cleaning',title:'Service',approvalStatus:'pending',problems:[],
   scope:{source:'serviceProviders',mode:'offer',listingId:'review',destinationId:'phuket',ownerId:'host',partnerId:'operator'},
 }
 assert.equal(offerReviewAction(offer,['missing']),'draft')
 assert.equal(offerReviewAction(offer,['due']),'draft')
 assert.equal(offerReviewAction({...offer,approvalStatus:'approved'},['revoked']),'draft')
 assert.equal(offerReviewAction({...offer,link:'inactive'},[]),'draft')
 assert.equal(offerReviewAction({...offer,problems:['amount']},[]),'draft')
 assert.equal(offerReviewAction({...offer,problems:['onRequest','image']},[]),'draft')
 assert.equal(offerReviewAction({...offer,problems:['onRequest']},[]),'request')
 assert.equal(offerReviewAction(offer,[]),'verify_instant')
 assert.equal(offerReviewAction({...offer,approvalStatus:'approved'},[]),'verify_instant')
})
