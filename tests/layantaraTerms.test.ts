import test from 'node:test'
import assert from 'node:assert/strict'
import {RATE_COLUMNS,guestNight,readLayantaraTerms,type LayantaraTerms} from '../src/domain/layantaraTerms'
import {availability,calendar,iso,parseRates,partnerRates,serial,settlement,type Inventory} from '../server/layantaraModel'
import {reviewPrice,sameQuote} from '../server/layantaraGuard'
import {loadLayantaraTerms,forgetLayantaraTerms} from '../server/layantaraTerms'
import categories from '../src/data/layantara.json'

const terms:LayantaraTerms={supplier:'Layantara Villa Resort',source:'Partner contract 2030',verifiedAt:'2030-01-05',markupPercent:20,ratePeriods:null}
const inv=():Inventory=>({start:serial('2030-06-01'),end:serial('2030-06-01')+60,active:new Set(['V1']),bookings:[],blocked:new Map([['V1',new Set<number>()]])})
const from='2030-06-01',until='2030-06-03'

test('Layantara terms accept only complete, dated operator data',()=>{
 assert.deepEqual(readLayantaraTerms(terms),terms)
 const windows=[{from:'2030-08-01',until:'2030-09-01',column:'Peak'},{from:'2030-07-01',until:'2030-08-01',column:'Green'}]
 assert.deepEqual(readLayantaraTerms({...terms,ratePeriods:windows}).ratePeriods,[windows[1],windows[0]])
 assert.equal(readLayantaraTerms({...terms,supplier:'  Layantara  ',markupPercent:0}).supplier,'Layantara')
 const start=serial('2031-01-01')
 const broken:unknown[]=[undefined,{},{...terms,supplier:' '},{...terms,source:''},{...terms,verifiedAt:'2030-02-30'},
  {...terms,markupPercent:12.5},{...terms,markupPercent:-1},{...terms,markupPercent:301},{...terms,markupPercent:'20'},
  {...terms,ratePeriods:[]},{...terms,ratePeriods:[windows[0],windows[0]]},
  {...terms,ratePeriods:[{...windows[0],until:'2030-08-01'}]},{...terms,ratePeriods:[{...windows[0],from:'2030-09-02'}]},
  {...terms,ratePeriods:[{...windows[0],column:'Unknown'}]},{...terms,ratePeriods:[{...windows[0],column:'Villa type'}]},
  {...terms,ratePeriods:[{...windows[0],extra:1}]},{...terms,ratePeriods:[['2030-01-01','2030-02-01','Peak']]},
  {...terms,ratePeriods:Array.from({length:61},(_,i)=>({from:iso(start+i*2),until:iso(start+i*2+1),column:'Peak'}))}]
 for(const value of broken)assert.throws(()=>readLayantaraTerms(value))
 assert.equal(RATE_COLUMNS.length,7)
})

test('guest price uses the operator markup, rounds per night and is on request without terms',()=>{
 assert.equal(guestNight(20,1000),1200)
 assert.equal(guestNight(0,1000),1000)
 assert.equal(guestNight(25,101),126)
 assert.equal(guestNight(null,1000),null)
 const rates=parseRates('gr2,2030-06-01,2030-07-01,10000,1,29')
 assert.deepEqual(availability(inv(),rates,from,until,20).options,[{code:'V1',total:2400000}])
 assert.deepEqual(availability(inv(),rates,from,until,0).options,[{code:'V1',total:2000000}])
 assert.deepEqual(availability(inv(),rates,from,until,null).options,[{code:'V1',total:null}])
 assert.equal(settlement(rates,['V1'],from,until,null),null)
 const quote=settlement(rates,['V1'],from,until,20)
 assert.deepEqual(quote,{netSatang:2000000,commissionSatang:400000,grossSatang:2400000,currency:'THB',markupPercent:20})
 assert.equal(settlement(rates,['V1'],from,until,25)?.grossSatang,2500000)
 assert.equal(reviewPrice(inv(),rates,['V1'],from,until,20)?.grossSatang,2400000)
 assert.equal(sameQuote(quote,reviewPrice(inv(),rates,['V1'],from,until,25)),false,'a changed markup changes the quote')
 assert.equal(calendar(inv(),rates,from,20).units[0].nights[0],1200000)
 assert.equal(calendar(inv(),rates,from,null).units[0].nights[0],null)
})

test('operator rate windows replace the built-in schedule in full, with gaps quoted',()=>{
 const grid=[['Villa type',...RATE_COLUMNS],...categories.map(c=>[c.name.split(' · ')[0],10,20,30,40,50,60,70])]
 const rates=partnerRates(grid,[{from:'2030-06-01',until:'2030-06-02',column:'Green'},{from:'2030-06-03',until:'2030-06-04',column:'Peak'}])
 assert.equal(settlement(rates,['V1'],'2030-06-01','2030-06-02',20)?.grossSatang,8400)
 assert.equal(settlement(rates,['V1'],'2030-06-01','2030-06-04',20),null,'the gap has no rate')
 assert.equal(settlement(partnerRates(grid),['V1'],from,until,20),null,'the built-in schedule stays the default')
 assert.equal(partnerRates(grid).length>rates.length,true)
})

test('server reads Layantara terms once a minute and quotes on request when they are missing or invalid',async()=>{
 const db=(data:unknown)=>({collection:()=>({doc:()=>({get:async()=>({exists:data!==undefined,get:()=>data})})})}) as never
 for(const value of [undefined,{...terms,markupPercent:'25'},{}]){
  forgetLayantaraTerms()
  assert.equal(await loadLayantaraTerms(db(value)),undefined)
 }
 forgetLayantaraTerms()
 assert.deepEqual(await loadLayantaraTerms(db(terms),1000),terms)
 assert.deepEqual(await loadLayantaraTerms(db(undefined),30000),terms,'cached for a minute')
 assert.equal(await loadLayantaraTerms(db(undefined),70000),undefined)
 assert.equal(await loadLayantaraTerms(null,140000),undefined)
 forgetLayantaraTerms()
})
