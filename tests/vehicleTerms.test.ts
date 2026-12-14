import {test} from 'node:test'
import assert from 'node:assert/strict'
import {vehicleKey,vehicleMatches,validTerms} from '../src/domain/vehicleTerms'
test('vehicle facets work across fleet, bike and provider namespaces',()=>{
 const a=vehicleKey('cars','fleet','1'),b=vehicleKey('bikes','catalog','1'),c=vehicleKey('cars','provider','1')
 assert.equal(new Set([a,b,c]).size,3)
 for(const k of [a,b,c]){
  assert.ok(vehicleMatches(k,{seats:2,gear:'auto'},undefined,'up_to_5','auto'))
  assert.ok(!vehicleMatches(k,{},undefined,'up_to_5','all'))
  assert.ok(vehicleMatches(k,{seats:1},7,'mpv_6_plus','all'))
  assert.ok(!vehicleMatches(k,{},7,'mpv_6_plus','auto'))
 }
 assert.ok(!vehicleMatches(vehicleKey('food','provider','2'),{},4,'up_to_5','all'))
 assert.ok(validTerms({deposit:'0 THB',seats:3}))
 assert.ok(!validTerms({seats:-1}))
})
import {vehicleInventory,saveTerms} from '../src/domain/vehicleInventory'
test('inventory joins same supplier and asset, migrates terms once and rejects stale writes',()=>{
 const listing:any={approvalStatus:'approved',id:'1',ownerId:'alice',destinationId:'phuket'}
 const offer={...listing}
 const provider={...listing,ownerId:'bob'}
 const inputs=[{listing,key:'fleet_1',kind:'cars'},{listing:offer,key:'catalog_1',kind:'cars'},{listing:provider,key:'provider_1',kind:'cars'}]
 const old={catalog_1:{deposit:'3000'}}
 const inventory=vehicleInventory(inputs,old)
 assert.ok(inventory.visible(listing)&&!inventory.visible(offer)&&inventory.visible(provider))
 assert.deepEqual(inventory.terms.fleet_1,old.catalog_1)
 assert.equal(inventory.terms.provider_1,undefined)
 const {id,legacy}=inventory.bindings.fleet_1
 const base=JSON.stringify(old.catalog_1)
 const next=saveTerms(old,id,legacy,base,{deposit:'1000'})
 assert.deepEqual(Object.keys(next),[id])
 assert.throws(()=>saveTerms(next,id,legacy,base,{}))
 assert.equal(vehicleInventory(inputs.slice(1),next).terms.catalog_1.deposit,'1000')
})

import {migrateTerms} from '../src/domain/vehicleInventory'
import {test as migrationTest} from 'node:test'
migrationTest('bulk migration is repeatable, preserving disputed and unpublished records',()=>{
 const terms={fleet:{insurance:'a'},provider:{insurance:'b'},catalog:{insurance:'c'},hidden:{insurance:'h'}}
 const bindings={fleet:{id:'one',legacy:['fleet']},provider:{id:'two',legacy:['provider','catalog']}}
 const plan=migrateTerms(terms,bindings)
 assert.equal(plan.moved,1)
 assert.deepEqual(plan.conflicts,['provider','catalog'])
 assert.deepEqual(plan.terms,{one:terms.fleet,provider:terms.provider,catalog:terms.catalog,hidden:terms.hidden})
 assert.equal(migrateTerms(plan.terms,bindings).moved,0)
})
