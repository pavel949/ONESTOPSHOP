import {stockWeek} from '../server/stockWeek'
import test from 'node:test'
import assert from 'node:assert/strict'
import {changeStock,pricedFirst,stayPrice,stayTotal,type Change} from '../src/domain/managedStock'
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
   const nights=calendar(local.inventory,local.rates,day,20).units.find(u=>u.code==='V1')!.nights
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
 const result=availability(localRules(source,[],updated).inventory,[],from,'2032-06-03',20)
 assert(result.options.some(o=>o.code==='V1'))
 assert(!result.options.some(o=>o.code==='V7'))
 assert.throws(()=>changeStock(group,{...rule,minimum:0},day))
 assert.throws(()=>changeStock(group,{...rule,ids:['D201']},day))
})

test('external apartment occupancy survives release, is separate from rates and rejects malformed replacements',()=>{
 const imported=changeStock({},{...rate,action:'import',ids:['D201'],calendar:day+','+rate.until},day)
 const open=changeStock(imported,{...rate,action:'release'},day)
 assert.equal(stayTotal(open,'D201',day,rate.until),-1)
 assert.equal(stayTotal(open,'D201',rate.until,'2032-02-06'),null)
 assert.throws(()=>changeStock(open,{...rate,action:'import',calendar:'bad',ids:['D201']},day))
})
test('delegated scope, tasks, transactional revoke and revision guarded undo',async()=>{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^(127.0.0.1|localhost):\d+$/)
 process.env.LEDGER_PROJECT_ID='demo-staff'
 const {initLedger,ledgerDb}=await import('../server/ledger')
 assert(initLedger())
 const db=ledgerDb()!
 const {scopeOf,operations}=await import('../server/stockOps')
 const {canEdit,projectOf,visibleStock}=await import('../src/domain/stockAccess')
 const manager={uid:'manager'},staff={uid:'staff'}
 await db.doc('admins/manager').set({active:true})
 const grant={op:'grant',uid:staff.uid,projects:[projectOf('D201')],rights:['task','block']}
 assert.equal(await operations(db,staff,grant),null)
 assert(await operations(db,manager,grant))
 const s=await scopeOf(db,staff)
 assert(!canEdit(s,{...rate,action:'block'}))
 assert(!canEdit(s,{...rate,ids:['D201']}))
 const block:Change={...rate,ids:['D201'],action:'block'}
 assert(canEdit(s,block))
 const redacted=visibleStock(changeStock(changeStock({},rate,day),{...rate,action:'monthly',price:'45000'},day),s)
 assert(!redacted.H608&&!redacted.D201.rates&&!redacted.D201.monthly)
 const task={op:'task',day,kind:'clean',note:'Test',unit:'D201'}
 assert(await operations(db,staff,task))
 assert.equal(await operations(db,staff,{...task,unit:'H608'}),null)
 const write=(revision:number)=>saveStock(db,staff.uid,async tx=>canEdit(await scopeOf(db,staff,tx),block),revision,block)
 assert.equal(await write(0),200)
 assert(await operations(db,manager,{...grant,projects:[]}))
 assert.equal(await write(1),403)
 assert.equal(await operations(db,staff,{op:'undo',revision:1}),null)
 assert(await operations(db,manager,{op:'undo',revision:1}))
 assert.equal(await operations(db,manager,{op:'undo',revision:1}),null)
 assert.equal((await db.doc('layantaraConfig/rates').get()).get('managed.D201.blocks'),undefined)
 await db.terminate()
})

test('villa long stay overrides are explicit, scoped and reset independently',async()=>{
 const {settlement}=await import('../server/layantaraModel')
 const {visibleStock,projectOf}=await import('../src/domain/stockAccess')
 const source={start:serial(day),end:serial('2032-05-01'),active:new Set(codes),bookings:[],blocked:new Map(codes.map(id=>[id,new Set<number>()]))}
 const short={...rate,ids:['V1'],until:'2032-03-02',price:'10000'}
 const long={...short,longStay:true,price:'7000'}
 const base=changeStock({},short,day)
 const priced=changeStock(base,long,day)
 const calc=(s:typeof priced,end:string)=>settlement(localRules(source,[],s).rates,['V1'],day,end,20)?.grossSatang
 assert.equal(calc(base,long.until),undefined)
 assert.equal(calc(priced,long.until),25200000)
 assert.equal(settlement(localRules(source,[],priced).rates,['V1'],day,long.until,null),null)
 assert.equal(calc(priced,'2032-03-03'),undefined)
 assert.equal(calc(priced,'2032-02-06'),6000000)
 assert(!visibleStock(priced,{projects:[projectOf('V1')!],rights:['block']}).V1.longRates)
 assert.throws(()=>changeStock(priced,{...long,ids:['D201']},day))
 assert.deepEqual(changeStock(priced,{...long,action:'reset'},day).V1.rates,base.V1.rates)
})

test('an apartment shows only prices the owner typed: the stay, the month or the lowest night ahead',()=>{
 const month:Change={ids:['D201','H608'],action:'monthly',from:'',until:'',price:'45 000'}
 assert.throws(()=>changeStock({},month,day),'a price with a space is not guessed')
 assert.throws(()=>changeStock({},{...month,price:'45000',ids:['V1']},day),'villas have their own long-stay rates')
 for(const price of ['0','-1','1.234'])assert.throws(()=>changeStock({},{...month,price},day))
 const nights={from:day,until:'2032-02-04'},long={from:day,until:'2032-03-02'}
 assert.deepEqual(stayPrice({},'D201',day,nights),{kind:'ask'})
 const monthly=changeStock({},{...month,price:'45000'},day)
 assert.deepEqual(stayPrice(monthly,'D201',day),{kind:'month',satang:4500000})
 assert.deepEqual(stayPrice(monthly,'D201',day,long),{kind:'month',satang:4500000})
 const both=changeStock(monthly,rate,day)
 assert.deepEqual(stayPrice(both,'D201',day),{kind:'night',satang:399950})
 assert.deepEqual(stayPrice(both,'D201',day,nights),{kind:'total',satang:1199850})
 assert.deepEqual(stayPrice(both,'D201',day,long),{kind:'month',satang:4500000})
 assert.deepEqual(stayPrice(both,'D201','2032-02-05'),{kind:'month',satang:4500000},'past nights are not a price')
 const shut=changeStock(both,{...rate,ids:['D201'],action:'block'},day)
 assert.deepEqual(stayPrice(shut,'D201',day,nights),{kind:'closed'})
 const cleared=changeStock(both,{...month,ids:['D201'],price:''},day)
 assert(!('monthly' in cleared.D201)&&cleared.D201.rates&&cleared.H608.monthly)
 assert.deepEqual(pricedFirst([{id:'F705'},{id:'H608'},{id:'230'},{id:'D201'}],both,day).map(u=>u.id),['H608','D201','F705','230'])
})
