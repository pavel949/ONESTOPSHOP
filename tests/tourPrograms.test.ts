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

import {parseDepartures,departureTimes} from '../src/domain/tourPrograms'
test('departure date, withdrawal and local cutoff are enforced before a request',()=>{
 const times=['2030-06-04 13:30','2030-06-04 07:30','2030-06-04 07:29']
 const now=new Date('2030-06-04T00:30:01Z')
 assert.deepEqual(departureTimes(tourInfo({departures:times}),'phuket','2030-06-04',now),['13:30'])
 assert.deepEqual(departureTimes(tourInfo({departures:times.slice(1)}),'phuket','2030-06-04',now),[])
 assert.deepEqual(departureTimes(tourInfo({departures:times}),'phuket','2030-06-05',now),[])
 for(const invalid of [['2030-02-29 08:30'],['2028-02-29 24:00'],[times[0],times[0]]])assert.equal(parseDepartures(invalid),undefined)
})

import {parseTickets,ticketQuote} from '../src/domain/tourPrograms'
test('ticket requests bind class, price, party limit and performance, including sold-out and withdrawn classes',()=>{
 const performance='2030-06-04 13:30',later='2030-06-04 19:30'
 const departures=[performance,later]
 const row=performance+' | VIP | 45 | 3'
 const tickets=[row,performance+' | Regular | 20 | 0',later+' | VIP | 55 | 2']
 const info=tourInfo({departures,tickets})
 const [vip,regular]=parseTickets(info.tickets,departures)!
 const key=JSON.stringify(vip)
 assert.equal(ticketQuote(info,performance,key,3)?.total,135)
 assert.equal(ticketQuote(info,later,key,1),undefined)
 assert.equal(ticketQuote(info,performance,JSON.stringify(regular),1),undefined)
 for(const q of [0,1.1,4])assert.equal(ticketQuote(info,performance,key,q),undefined)
 for(const rows of [[],[row.replace('45','50')],[row.slice(0,-1)+'0']])
  assert.equal(ticketQuote(tourInfo({departures,tickets:rows}),performance,key,1),undefined)
 for(const rows of [[row,row.toLowerCase()],[row.replace('45','-1')],[row+'0.5'],['bad']])assert.equal(parseTickets(rows,departures),undefined)
 assert.equal(parseTickets([row],[later]),undefined)
})

import {requestSessions} from '../src/domain/tourPrograms'
test('showtimes use local cutoff and require a published class for the whole party',()=>{
 const now=new Date('2030-06-04T05:00:00Z')
 const departures=['2030-06-04 11:30','2030-06-04 12:00','2030-06-04 15:00','2030-06-05 09:00']
 const plan=tourInfo({departures})
 assert.deepEqual(requestSessions(plan,'phuket','',2,now),departures.slice(2))
 assert.deepEqual(requestSessions(plan,'phuket','2030-06-05',2,now),departures.slice(3))
 const tickets=departures.map((d,i)=>d+'|Seat|20|'+(i===2?0:4))
 assert.deepEqual(requestSessions({...plan,tickets},'phuket','',3,now),departures.slice(3))
 assert.deepEqual(requestSessions({...plan,tickets},'phuket','',5,now),[])
 assert.deepEqual(requestSessions(undefined,'phuket','',2,now),[])
})
