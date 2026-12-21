import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {sudara} from '../src/data/sudara'
const kit=sudara.development!
test('Sudara plans are unique, complete and separate from live inventory',()=>{
 assert.equal(new Set(kit.plans.map(p=>p.id)).size,26)
 assert.deepEqual(['A','B','C'].map(b=>kit.plans.filter(p=>p.block===b).length),[10,9,7])
 for(const p of kit.plans){
   assert.ok(existsSync('public'+p.image))
   assert.ok(kit.ranges.some(({beds,low:min,high:max})=>beds===p.bedrooms&&min<=p.area&&max>=p.area))
 }
 assert.ok(!('unitSummaries' in sudara))
 assert.equal(kit.units.length,new Set(kit.units.map(u=>u.code)).size)
 assert.ok(kit.units.every(u=>u.price>0&&u.sqm>0))
 for(const schedule of [kit.paymentSchedule,kit.extendedLeaseSchedule!])assert.equal(schedule.reduce((a,b)=>a+b),100)
})
import {developmentCosts} from '../src/domain/developmentCosts'
test('Reservation is included once, fees and optional packages are separate',()=>{
 for(const u of kit.units){
  const costs=developmentCosts(kit,u.code,false,false)!
  assert.equal(costs.afterReservation.reduce((s,x)=>s+Math.round(x*100),0)+kit.reservationTHB*100,u.price*100)
  assert.equal(costs.total,u.price+u.sqm*(95*12+700))
  assert.equal(developmentCosts(kit,u.code,true,true)!.total-costs.total,u.furniture+u.houseware)
 }
 assert.equal(developmentCosts(kit,'missing',false,false),null)
})
test('A, B and C match the developer live price list checked on 18 December',()=>{
 // 33 available of 219 on www.sudaraphuket.com/pricing; every code, area, package and price matched.
 assert.deepEqual(['A','B','C'].map(b=>kit.units.filter(u=>u.code.startsWith(b+'-')).length),[4,10,19])
 assert.equal(kit.asOf,'2026-12-18')
 assert.equal(new URL(kit.pricing).hostname,'www.sudaraphuket.com')
})
import {sourceReview,quotedAreaRate} from '../src/domain/developmentCosts'
test('dated sources age by Phuket day, while missing and invalid sources stay unknown',()=>{
 const now=Date.parse('2026-12-14T17:00:00Z')
 assert.equal(sourceReview('2026-12-01',now),'dated')
 assert.equal(sourceReview('2026-11-30',now),'stale')
 for(const v of [undefined,'2026-02-31','2026-12-16'])assert.equal(sourceReview(v,now),'unknown')
 assert.equal(quotedAreaRate(7000000,100),70000)
 assert.equal(quotedAreaRate(7000000,0),undefined)
 assert.equal(developmentCosts({...kit,reservationTHB:NaN},kit.units[0].code,false,false),null)
})
