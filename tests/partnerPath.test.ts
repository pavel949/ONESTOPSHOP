import {test} from 'node:test'
import assert from 'node:assert/strict'
import {partnerDetails} from '../src/components/BecomePartnerPortal'
test('management uses the property track and a single review marker',()=>{
  assert.deepEqual(partnerDetails('management_company',' [management_company] Phuket'),{track:'property_owner',portfolioSummary:'[management_company] Phuket'})
})
test('owner and service paths never inherit a management marker',()=>{
  for(const track of ['service_provider','experience_operator','property_owner'] as const)
    assert.deepEqual(partnerDetails(track,'[management_company] Phuket'),{track,portfolioSummary:'Phuket'})
})
