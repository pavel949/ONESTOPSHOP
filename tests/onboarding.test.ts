import {test} from 'node:test';
import assert from 'node:assert/strict';
import {marketParams, monthly, niches} from '../src/domain/marketHubs';
import {customerHref,supplierHref,supplierLane} from '../src/domain/invite';
import {fromQuiz,goals,visitTarget,makeVisit} from '../src/domain/visit';
import {supplyIntent, supplyTrack, type SupplyLane} from '../src/domain/supplyIntent';

test('every invitation round-trips using public context only',()=>{
  for(const market of ['situations','experiences','stays','services','investments',monthly,...niches] as const){
    const url=new URL(customerHref('phuket','th',market),'https://example.test/?role=admin&desk=partners');
    const params=marketParams(url.pathname,url.search);
    assert.equal(params.get('tab'),typeof market==='string'?market:market[0]);
    assert.equal(params.get('lang'),'th');
    if(typeof market!=='string') assert.equal(params.get(market[4]),market[5]);
    assert.equal(params.has('role') || params.has('desk'),false);
  }
  for(const lane of Object.keys(supplyTrack) as SupplyLane[]){
    const p=new URL(supplierHref('bali','fr',lane),'https://example.test').searchParams;
    assert.deepEqual([...p.keys()],['tab','lang','dest','track','supply']);
    assert.deepEqual(supplyIntent(p.get('track'),p.get('supply')),{track:supplyTrack[lane],supply:lane});
  }
  assert.equal(supplierLane('experiences','yachts'),'yachts');
  assert.equal(supplierLane('services','flowers'),'flowers');
  assert.equal(supplierLane('investments','new-developments'),'developer');
  assert.equal(supplierLane('investments','resale'),'sales');
  assert.equal(supplierLane('services','car-rental'),'cars');
});
test('every quick plan task links to an existing specialist marketplace',()=>{
  for(const goal of Object.keys(goals) as (keyof typeof goals)[]){
    const visit=makeVisit(goal);
    assert.equal(visit.monthlyUsd,undefined);
    for(const task of visit.tasks) assert.equal(visitTarget(task)?.[1],task);
  }
});
test('priorities shape the plan without duplicate actions, invented guest counts or a visa decision',()=>{
  const pref={role:'expat',budget:1280,withKids:true,servicesNeeded:['visa','schools','banking','escrow','other','__proto__']} as const;
  const visit=fromQuiz({...pref,servicesNeeded:[...pref.servicesNeeded]});
  assert.deepEqual(visit,{goal:'settle',tasks:['monthly','visas','schools','banking','legal','cleaning'],monthlyUsd:1280});
  assert.equal(fromQuiz({...pref,servicesNeeded:[],budget:NaN}).monthlyUsd,undefined);
  assert.equal(fromQuiz({...pref,servicesNeeded:[],role:'investor'}).monthlyUsd,undefined);
  assert.equal(fromQuiz({...pref,servicesNeeded:[],role:'owner'}).tasks[0],'host');
  assert.ok(fromQuiz({...pref,servicesNeeded:[],role:'tourist'}).tasks.includes('tours'));
});
