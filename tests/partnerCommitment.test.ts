import {catalogTrack,charterTrack} from '../src/domain/partnerScope'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {Firestore,Transaction} from 'firebase-admin/firestore'
import {canCommitPartner} from '../server/partnerCommitment'
import {marketAvailability} from '../server/marketAvailability'

const listing={partnerId:'service12',destinationId:'phuket',ownerId:'merchant',approvalStatus:'approved'}
const agreement={track:'service_provider',status:'approved',userId:'merchant',destinationId:'phuket'}
function fake(account?:Record<string,unknown>){
 const reads:string[]=[]
 const db={collection:(c:string)=>({doc:(id:string)=>c+'/'+id})} as unknown as Firestore
 const tx={get:async(path:string)=>{
   reads.push(path)
   const data:Record<string,unknown>|undefined=path==='partnerAccounts/service12'?account:
     ['serviceProviders/offer','properties/offer'].includes(path)?listing:undefined
   return {exists:!!data,data:()=>data,get:(k:string)=>data?.[k]}
 }} as unknown as Transaction
 return {db,tx,reads}
}
test('new linked reservations require exact approved owner and destination in the transaction',async()=>{
 for(const [account,allowed] of [[agreement,true],[undefined,false],[{...agreement,status:'suspended'},false],[{...agreement,track:'experience_operator'},false],[{...agreement,track:undefined},false],
   [{...agreement,userId:'other'},false],[{...agreement,destinationId:'other'},false],[{...agreement,destinationId:undefined},false]] as const){
   const {db,tx,reads}=fake(account)
   assert.equal(await canCommitPartner(db,listing,tx,undefined,'service_provider'),allowed)
   assert.deepEqual(reads,['partnerAccounts/service12'])
 }
})
test('unlinked inventory and accepted fulfilment remain independent of subsequent suspension',async()=>{
 const {db,tx,reads}=fake({...agreement,status:'suspended'})
 assert.equal(await canCommitPartner(db,{...listing,partnerId:null},tx,'pending','service_provider'),true)
 assert.equal(await canCommitPartner(db,listing,tx,'accepted','service_provider'),true)
 assert.equal(await canCommitPartner(db,{...listing,partnerId:'bad/path'},tx,undefined,'service_provider'),false)
 assert.deepEqual(reads,[])
})
test('suspension blocks both service and property pending settlement through marketAvailability',async()=>{
 for(const service of [true,false]){
   const {db,tx}=fake({...agreement,status:'suspended',track:service?'service_provider':'property_owner'})
   const data:Record<string,unknown>={status:'pending',providerId:'offer',stayId:'offer'}
   const order={ref:{parent:{id:service?'serviceTickets':'bookings'}},id:service?'ticket':'prbk_test',
     get:(k:string)=>data[k],data:()=>data} as unknown as FirebaseFirestore.DocumentSnapshot
   assert.equal(await marketAvailability(db,order,tx),'Partner unavailable')
 }
})
test('an approved operator at the same destination cannot substitute another capability',async()=>{
 const {db,tx}=fake({...agreement,track:'experience_operator'})
 for(const group of ['experiences','custom'])assert.equal(await canCommitPartner(db,listing,tx,'pending',catalogTrack(group)),true)
 for(const group of ['services','mobility','unknown'])assert.equal(await canCommitPartner(db,listing,tx,'pending',catalogTrack(group)),false)
 assert.equal(await canCommitPartner(db,listing,tx,'pending','property_owner'),false)
 assert.equal(await canCommitPartner(db,listing,tx,'pending',charterTrack('yacht')),true)
 assert.equal(await canCommitPartner(db,listing,tx,'pending',charterTrack('car')),false)
 assert.equal(await canCommitPartner(db,listing,tx,'pending',charterTrack('unknown')),false)
})
