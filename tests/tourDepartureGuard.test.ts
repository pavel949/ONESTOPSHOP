import {test} from 'node:test'
import assert from 'node:assert/strict'
import {marketAvailability} from '../server/marketAvailability'

test('stale catalog checkout cannot settle request-only departures through the transaction',async()=>{
 const db:any={collection:(c:string)=>({doc:(id:string)=>c+'/'+id})}
 const fields:Record<string,unknown>={stayId:'trip',durationMonths:1,checkInDate:'2030-01-01'}
 const order:any={id:'sample',ref:{parent:{id:'bookings'}},get:(k:string)=>fields[k]}
 const docs:Record<string,any>={
  'catalogOfferings/trip':{approvalStatus:'approved',destinationId:'phuket',verticalId:'tours',pricingUnit:'per_trip'},
  'catalogVerticals/tours':{group:'experiences',isActive:true},
  'platformRegistries/tour_programs_phuket':{payload:{programs:{trip:{departures:['2030-01-01 12:00']}}}}
 }
 const tx:any={get:async (p:string)=>({exists:!!docs[p],get:(k:string)=>docs[p]?.[k],data:()=>docs[p]}),getAll:async()=>[]}
 const check=()=>marketAvailability(db,order,tx)
 assert.equal(await check(),'Scheduled departures require operator confirmation')
 fields.childrenCount=1
 assert.equal(await check(),'Scheduled departures require operator confirmation')
 delete fields.childrenCount
 delete docs['platformRegistries/tour_programs_phuket']
 assert.equal(await check(),null)
 docs['catalogOfferings/trip'].verticalId='sea_programs'
 fields.durationMonths=2
 assert.equal(await check(),'One charter per booking')
})
