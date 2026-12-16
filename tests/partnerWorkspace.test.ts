import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {PartnerAccount,CatalogVertical} from '../src/types'
import {partnerWorkspace} from '../src/domain/partnerWorkspace'
import {supplyTrack,supplyPrefix,type SupplyLane} from '../src/domain/supplyIntent'

const targets = {stays:'property',managed:'property',sales:'property',developer:'property',experiences:'experience',tours:'experience',
  yachts:'fleet',restaurants:'experience',events:'experience',wellness:'experience',services:'service',
  cars:'fleet',bikes:'service',flowers:'catalog',transfers:'service',assistance:'service'} as const
const make = (lane:SupplyLane) => ({
  id:'selected',userId:'owner',status:'approved',destinationId:'phuket',
  track:lane==='managed'?'property_owner':supplyTrack[lane],
  portfolioSummary:lane==='managed'?'[management_company] summary':supplyPrefix(lane)+'summary',
}) as PartnerAccount
const verticals=['flowers','restaurants','events'].map(id=>({id,group:id==='flowers'?'services':'experiences',isActive:true})) as CatalogVertical[]
for (const lane of Object.keys(supplyTrack) as SupplyLane[]) {
  test('opens the matching publisher for '+lane+' without assigning its agreement',()=>{
    const account=make(lane)
    const desk=targets[lane]==='property'?'owner':'provider'
    const hint=partnerWorkspace([{...account,id:'other'},account],'selected','owner','phuket',desk,verticals)
    assert.equal(hint?.lane,lane)
    assert.equal(hint?.target,targets[lane])
    assert.equal(hint?.account,account)
    assert.equal(hint?.verticalId,['flowers','restaurants','events'].includes(lane)?lane:undefined)
    assert.equal(hint?.serviceCategory,lane==='flowers'?'household':lane==='transfers'?'transfer':lane==='bikes'?'auto_rental':undefined)
    assert.equal('partnerId' in hint!,false)
  })
}
test('rejects another partner, region, desk or inactive agreement, and keeps disabled categories out',()=>{
  const a=make('flowers')
  const open=(account:PartnerAccount,desk='provider')=>partnerWorkspace([account],'selected','owner','phuket',desk,[])
  for(const patch of [{id:'other'},{userId:'other'},{destinationId:'bali'},{status:'suspended'},{status:'pending'},{status:'rejected'}])
    assert.equal(open({...a,...patch} as PartnerAccount),undefined)
  assert.equal(open(a,'owner'),undefined)
  assert.equal(open(a)?.target,'service')
  assert.equal(open(a)?.verticalId,undefined)
  assert.equal(open({...a,portfolioSummary:'[Yachts] fake'})?.target,'service')
})
