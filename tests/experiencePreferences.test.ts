import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scheduledParty,validDeparturePreference,validExperienceDate} from '../src/domain/experiencePreferences'
const listing={pricingUnit:'per_person',priceAmount:100,capacity:8}
const plan={program:'Beach',languages:['EN'],maxAge:12,childUsd:40}

test('scheduled tour requests keep the original party size and apply child fares only with eligible ages',()=>{
  const party=scheduledParty(listing,4,2,'5, 12',plan)!
  assert.equal(party.adults,2)
  assert.equal(party.estimate,280)
  assert.match(party.summary,/4 guests · 2 adults · 2 children · Ages: 5, 12/)
  assert.equal(scheduledParty(listing,4,2,'5 12',{...plan,childUsd:0})?.estimate,200)
  assert.equal(scheduledParty(listing,4,2,'5 13',plan)?.estimate,undefined)
  assert.equal(scheduledParty(listing,4,2,'5 12')?.estimate,undefined)
  assert.equal(scheduledParty(listing,4,2,'',plan)?.estimate,undefined)
  assert.equal(scheduledParty(listing,4,2,'5 12',{...plan,tickets:['adult']})?.estimate,undefined)
  assert.equal(scheduledParty({...listing,pricingUnit:'per_trip'},4,2,'5 12',plan)?.estimate,undefined)
})
test('invalid party and incomplete age edits do not silently overwrite a request',()=>{
  for(const value of ['1','3 5 9','4.5 5','-1 6','5 18'])assert.equal(scheduledParty(listing,4,2,value,plan),undefined)
  for(const count of [4,2.5,-1])assert.equal(scheduledParty(listing,4,count,'',plan),undefined)
  assert.equal(scheduledParty(listing,9,1,'',plan),undefined)
})
test('charter departure uses the destination day, including midnight and expired windows',()=>{
  const now=new Date('2030-04-03T16:58:00Z')
  const allowed=(d:string,t:string,zone='phuket')=>validDeparturePreference(d,t,zone,now)
  assert.ok(allowed('2030-04-03','23:59'))
  assert.ok(!allowed('2030-04-03','23:58'))
  assert.ok(!allowed('2030-04-03','23:59','bali'))
  assert.ok(allowed('2030-04-04','00:00'))
  assert.ok(allowed('2030-04-04',''))
  assert.ok(!allowed('2030-04-04','24:00'))
  assert.ok(!allowed('2030-04-02',''))
  assert.ok(!validExperienceDate('2031-02-29','phuket',now))
})

import {experienceEstimate,sameProgramTerms,charterEstimate} from '../src/domain/experiencePreferences'
test('concierge estimates preserve charge units and do not infer adult fares for children',()=>{
 assert.deepEqual(experienceEstimate(listing,4,0),{unit:'person',usd:400})
 assert.deepEqual(experienceEstimate({...listing,pricingUnit:'per_trip'},4,1),{unit:'group',usd:100})
 assert.deepEqual(experienceEstimate(listing,4,1,300),{unit:'family',usd:300})
 assert.equal(experienceEstimate(listing,4,1),undefined)
 assert.equal(experienceEstimate(listing,0,0),undefined)
 assert.equal(experienceEstimate({...listing,pricingUnit:'per_hour'},4,0),undefined)
})
test('requests must review changed guide, fare, cancellation and schedule rules',()=>{
 const shown={...plan,departures:['2031-01-01 12:00'],cancelHours:24}
 assert.ok(sameProgramTerms(shown,shown,'EN',1))
 for(const changed of [{program:'Different'},{languages:['RU']},{cancelHours:48},{childUsd:50},{maxAge:10},{tickets:[]},{departures:undefined}]){
  assert.equal(sameProgramTerms(shown,{...shown,...changed},'EN',1),false)
 }
 assert.ok(sameProgramTerms(undefined,{program:'',languages:[]},'',0))
})
test('charter requests preserve THB prices, quote extras separately and never substitute a base price for an unpriced route',()=>{
 assert.deepEqual(charterEstimate('Bay',3531,100,[]),{amount:3531,currency:'THB',extrasPending:false})
 assert.deepEqual(charterEstimate('',0,90,['Lunch']),{amount:90,currency:'USD',extrasPending:true})
 assert.equal(charterEstimate('Bay',0,100,[]),undefined)
 assert.equal(charterEstimate('',0,0,[]),undefined)
})
