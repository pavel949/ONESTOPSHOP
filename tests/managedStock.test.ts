import {stockWeek} from '../server/stockWeek'
import test from 'node:test'
import assert from 'node:assert/strict'
import {changeStock,stayTotal,type Change} from '../src/domain/managedStock'
import {localRules,projectStock,saveStock} from '../server/managedStock'
import {availability,serial,calendar,codes} from '../server/layantaraModel'
import {initializeApp,deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'

const day='2032-02-01'
const rate:Change={ids:['D201','H608'],action:'rate',from:day,until:'2032-02-05',price:'3999,50'}
test('bulk rates split around closed nights and checkout is exclusive',()=>{
 const base=changeStock({},rate,day)
 assert.equal(stayTotal(base,'D201',day,rate.until),1599800)
 const later={...rate,ids:['D201'],from:'2032-02-03'}
 const blocked=changeStock(base,{...later,action:'block'},day)
 assert.equal(stayTotal(blocked,'D201',day,later.from),799900)
 assert.equal(stayTotal(blocked,'D201',day,rate.until),-1)
 const repriced=changeStock(blocked,{...later,price:'1000'},day)
 assert.equal(stayTotal(repriced,'D201',day,rate.until),-1)
 const released=changeStock(repriced,{...later,action:'release'},day)
 assert.equal(stayTotal(released,'D201',day,rate.until),999900)
 assert.equal(stayTotal(released,'H608',day,rate.until),1599800)
 assert.equal(stayTotal(changeStock(released,{...later,action:'reset'},day),'D201',day,rate.until),null)
})
test('protected ids, fields, date and currency boundaries',()=>{
 for(const patch of [{ids:['D201','V1']},{ids:['not-real']},{price:'1.002'},{price:'0'},{until:day},{from:'2032-02-31'},{action:'profile',ids:['D201'],profile:{capacity:0}},{action:'profile',ids:['D201'],profile:{project:'other'}}])
  assert.throws(()=>changeStock({},{...rate,...patch} as Change,day))
})
test('local overrides leave source calendar intact and add 20 percent once',()=>{
 const source={start:serial(day),end:serial(rate.until),active:new Set(codes),bookings:[],blocked:new Map(codes.map(id=>[id,new Set<number>()]))}
 source.blocked.get('V1')!.add(source.start)
 const change={...rate,ids:['V1'],price:'1000'}
 const prices=changeStock({},change,day)
 const close=changeStock(prices,{...change,action:'block'},day)
 for(const [stock,value] of [[close,-1],[changeStock(close,{...change,action:'release'},day),120000]] as const){
   const local=localRules(source,[],stock)
   const nights=calendar(local.inventory,local.rates,day).units.find(u=>u.code==='V1')!.nights
   assert.equal(nights[0],-1)
   assert.equal(nights[1],value)
   assert.equal(source.blocked.get('V1')!.size,1)
   assert.deepEqual(projectStock(stock),{})
 }
})
test('admin transaction rejects stale revisions and records one batch',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^(127\.0\.0\.1|localhost):\d+$/)
 const app=initializeApp({projectId:'demo-stock-'+Date.now()},'test-stock')
 try{
 const db=getFirestore(app)
 const ref=db.doc('layantaraConfig/rates')
 await ref.set({csv:'original'})
 const save=(ok:boolean)=>saveStock(db,'admin',async()=>ok,0,rate)
 assert.equal(await save(false),403)
 assert.deepEqual((await Promise.all([save(true),save(true)])).sort(),[200,409])
 assert.equal((await ref.get()).get('csv'),'original')
 assert.equal((await ref.collection('inventoryHistory').get()).size,1)
 assert.equal(await saveStock(db,'admin',async()=>true,1,{...rate,ids:['D201'],action:'profile',profile:{capacity:3}}),200)
 assert.equal((await ref.get()).get('managed.D201.profile.capacity'),3)
 const source={start:serial(day),end:serial(rate.until),active:new Set(codes),blocked:new Map(codes.map(id=>[id,new Set<number>()])),bookings:[{i:1,id:'RES-12',units:['V1'],arrival:day,departure:rate.until,status:'Confirmed'}]}
 await db.doc('resortLinks/RES-12').set({id:'sample'})
 const booking=db.doc('bookings/stay_sample')
 await booking.set({externalReservation:'RES-12',checkInDate:day,checkOutDate:rate.until,grossSatang:800000,status:'active',clientName:'PRIVATE'})
 const summary=await stockWeek(db,source,day)
 assert.equal(summary.stays[0].gross,800000)
 assert.equal(summary.stays[0].bookingId,'stay_sample')
 assert(!JSON.stringify(summary).includes('PRIVATE'))
 await booking.update({externalReservation:'RES-99'})
 assert.equal((await stockWeek(db,source,day)).stays[0].bookingId,undefined)
 }finally{await deleteApp(app)}
})

test('category arrival minimum allows a single villa exception without overriding resort rules',()=>{
 const from='2032-06-01',until='2032-06-09'
 const source={start:serial(from),end:serial(until),active:new Set(codes),bookings:[],blocked:new Map(codes.map(id=>[id,new Set<number>()]))}
 const rule:Change={...rate,ids:['V1','V7'],from,until,action:'minimum',minimum:5}
 const group=changeStock({},rule,day)
 const updated=changeStock(group,{...rule,ids:['V1'],minimum:2},day)
 const result=availability(localRules(source,[],updated).inventory,[],from,'2032-06-03')
 assert(result.options.some(o=>o.code==='V1'))
 assert(!result.options.some(o=>o.code==='V7'))
 assert.throws(()=>changeStock(group,{...rule,minimum:0},day))
 assert.throws(()=>changeStock(group,{...rule,ids:['D201']},day))
})
