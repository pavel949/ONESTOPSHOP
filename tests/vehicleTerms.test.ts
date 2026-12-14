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
