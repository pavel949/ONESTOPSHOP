import {test} from 'node:test'
import assert from 'node:assert/strict'
import {guestCount,anyBoat,parseTerms,yachtMatches} from '../src/domain/yachtOptions'
test('yacht passengers must fit vessel',()=>{
 assert.equal(guestCount(8,8),8)
 for(const n of [0,1.2,9,NaN])assert.throws(()=>guestCount(n,8))
})
test('unknown vessel inclusions never satisfy requested terms',()=>{
 const t=parseTerms({routes:['A','A'],crew:true,conditions:'No extras'})
 assert.deepEqual(t?.routes,['A'])
 assert.equal(yachtMatches('Port',t,{...anyBoat,crew:true,route:'A',marina:'Port'}),true)
 assert.equal(yachtMatches('Port',t,{...anyBoat,fuel:true}),false)
 assert.equal(yachtMatches('Port',undefined,{...anyBoat,crew:true}),false)
 assert.equal(yachtMatches('Port',t,{...anyBoat,marina:'B'}),false)
})
test('custom route is priced separately and survives registry roundtrip',()=>{
 const input={routes:['Lagoon','Island | 17500'],conditions:''}
 const parsed=parseTerms(input)
 assert.equal(parsed?.rates?.Island,17500)
 assert.equal(parsed?.rates?.Lagoon,undefined)
 assert.deepEqual(parseTerms(parsed),parsed)
 for(const routes of [['A | -1'],['A | 0'],['A | 1','A | 2'],['A | invalid']])assert.equal(parseTerms({...input,routes}),undefined)
})
import {validateRoute} from '../src/domain/yachtOptions'
test('route total from authoritative terms, no weekly substitution or stale rates',()=>{
 const terms=parseTerms({routes:['Coral | 3450'],conditions:''})
 const quote={name:'Coral',quotedThb:24150}
 assert.equal(validateRoute(terms,quote,7,34.5),700)
 assert.equal(validateRoute(terms,quote,7,32),755)
 assert.equal(validateRoute(terms,quote,8),0)
 assert.equal(validateRoute(terms,{...quote,quotedThb:24000},7),0)
 assert.equal(validateRoute(undefined,quote,7),0)
 assert.equal(validateRoute(terms,{...quote,name:'Other'},7),0)
})

import {routeSelection} from '../src/domain/yachtOptions'
test('unpriced itinerary stays enquiry-only even when vessel base price exists',()=>{
 const terms={crew:true,fuel:false,conditions:'',routes:['Route A','Route B'],rates:{'Route B':3450}}
 assert.equal(routeSelection(terms,'Route A',2),'request')
 assert.equal(routeSelection(terms,'Route B',2,[],34.5),'priced')
 assert.equal(routeSelection(terms,'Route B',2,[],32),'request')
 assert.equal(routeSelection(terms,'Route C',2),'withdrawn')
 assert.equal(routeSelection(undefined,'Route A',2),'withdrawn')
 assert.equal(routeSelection(terms,'',1),'base')
 assert.equal(routeSelection(terms,'Route A',61),'invalid')
})
test('optional crew services are request only, withdrawn extras invalidate the selection',()=>{
 const input={routes:['Bay | 2070'],conditions:'',extras:['Catering','Water sports']}
 const terms=parseTerms(input)
 assert.deepEqual(parseTerms(terms),terms)
 assert.equal(routeSelection(terms,'Bay',1,['Catering']),'request')
 assert.equal(routeSelection(terms,'',1,['Water sports']),'request')
 assert.equal(routeSelection(terms,'Bay',1,['Photo']),'withdrawn')
 assert.equal(routeSelection(terms,'Bay',1,[],34.5),'priced')
 assert.equal(routeSelection(terms,'Bay',1,[],32),'request')
 for(const extras of [[' '],['Lunch',' lunch'],['Name | 5'],Array.from({length:13},(_,i)=>String(i))])assert.equal(parseTerms({...input,extras}),undefined)
})

test('route quotes reject ambiguous notation and contradictory registry prices',()=>{
 const data={routes:['Bay | 2500'],conditions:'',rates:{Bay:2500}}
 for(const value of ['0x1000','1e4','0b1010','+2500','2500.0']){
  assert.equal(parseTerms({routes:['Bay | '+value],conditions:''}),undefined)
 }
 const disputed=parseTerms({...data,rates:{Bay:2400}})
 assert.equal(disputed,undefined)
 assert.equal(validateRoute(disputed,{name:'Bay',quotedThb:5000},2),0)
 assert.equal(routeSelection(parseTerms(data),'Bay',2),'request')
})

import {exactRouteUsd,routeUsd} from '../src/domain/yachtOptions'
test('THB itinerary settles exact multiples at any active server FX rate and rejects rounded substitutes',()=>{
 const quote={name:'Bay',quotedThb:10000}
 const terms=parseTerms({routes:['Bay | 10000'],conditions:''})
 assert.equal(routeUsd(quote),313) // 10000 / 32 rounded
 assert.equal(exactRouteUsd(quote,32),0)
 assert.equal(routeSelection(terms,'Bay',1),'request')
 const exact=parseTerms({routes:['Bay | 9600'],conditions:''})
 assert.equal(routeSelection(exact,'Bay',2,[],32),'priced')
 assert.equal(routeSelection(exact,'Bay',2,[],36.2),'request')
 assert.equal(exactRouteUsd({...quote,quotedThb:9600},undefined),300) // defaults to active live rate (32)
 assert.equal(exactRouteUsd({...quote,quotedThb:9600},0),0)
 assert.equal(exactRouteUsd({...quote,quotedThb:9600},32),300)
 assert.equal(exactRouteUsd({...quote,quotedThb:10350},34.5),300)
})

import { getThbPerUsd, setRuntimeThbPerUsd } from '../src/domain/seasonRules';
import { invalidatePaymentRailsCache, loadPaymentRails } from '../src/services/paymentRails';

test('an older config response cannot restore the stale FX rate after a refresh', async t => {
  const previous = getThbPerUsd();
  const pending: Array<(response: Response) => void> = [];
  t.mock.method(globalThis, 'fetch', () => new Promise<Response>(resolve => pending.push(resolve)));
  t.after(() => { invalidatePaymentRailsCache(); setRuntimeThbPerUsd(previous); });
  const configuration = (thbPerUsd: number) => new Response(JSON.stringify({ paymentRails: { thbPerUsd } }));
  invalidatePaymentRailsCache();
  const first = loadPaymentRails();
  const refresh = loadPaymentRails(true);
  pending[1](configuration(36.2));
  assert.equal((await refresh).thbPerUsd, 36.2);
  pending[0](configuration(32));
  assert.equal((await first).thbPerUsd, 36.2);
  assert.equal(getThbPerUsd(), 36.2);
});
