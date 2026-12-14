import test from 'node:test'
import assert from 'node:assert/strict'
import { emergencyDirectory, emergencyPhones, safetyCopy, safetyLocales } from '../src/components/Safety'
test('Phuket safety labels share reviewed official emergency directory',()=>{
  assert.equal(emergencyDirectory.url,'https://www.touristpolice.go.th/en/main')
  assert.equal(new Date(emergencyDirectory.checkedAt).toISOString(),'2026-12-14T12:40:27.000Z')
  assert.deepEqual(Object.fromEntries(emergencyPhones),{'1669':'ambulance','191':'police','1155':'tourist','199':'fire','1178':'border'})
  for(const locale of safetyLocales){
    assert.ok(safetyCopy(locale,'checked'))
    assert.ok(safetyCopy(locale,'source'))
    for(const [,key] of emergencyPhones)assert.ok(safetyCopy(locale,key))
  }
})
