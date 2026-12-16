import assert from 'node:assert/strict'
import test from 'node:test'
import {activationOrder, canLink, partnerInventory} from '../src/domain/partnerActivation'
import type {PartnerAccount, PropertyComplex, CharterListing, CatalogOffering, CatalogVertical, ServiceProvider} from '../src/types'

const stamp = (ms: number) => ({toMillis:()=>ms})
const account = {
  id:'resort', userId:'owner', destinationId:'phuket', status:'approved', track:'property_owner',
  portfolioSummary:'[management_company] portfolio', createdAt: stamp(1_000_000),
} as unknown as PartnerAccount
const listing = {
  id:'one', ownerId:account.userId, partnerId:account.id, title:'Listing', area:'Kata',
  destinationId:'phuket', approvalStatus:'approved', createdAt:stamp(1_120_000),
}
const empty = {propertyComplexes:[], providers:[], catalogVerticals:[], catalogOfferings:[], charters:[]}

test('activation requires the same agreement, owner, track and destination, deduplicates and ignores demo records',()=>{
  const inventory = partnerInventory({...empty,
    propertyComplexes:[
      listing, listing, {...listing,id:'bali',destinationId:'bali'},
      {...listing,id:'other-agreement',partnerId:'other'},
      {...listing,id:'wrong-owner',ownerId:'new'},
    ] as unknown as PropertyComplex[],
    providers:[{...listing,id:'wrong-track'}] as unknown as ServiceProvider[],
    charters:[{...listing,id:'ch_car_1',category:'car'}] as unknown as CharterListing[],
  })
  const result=inventory.activation(account)
  assert.deepEqual(result.milestone,{linked:1, live:1, unlinked:0, pending:0, minutes:2})
  assert.deepEqual(result.tasks,['repair','approved'])
  assert.deepEqual(result.mismatched.map(item=>item.key),['properties:bali','properties:wrong-owner','serviceProviders:wrong-track'])
  assert.deepEqual(inventory.transfers(account),[])
})

test('catalogue groups must be active and rejected and pending listings still need attention',()=>{
  const inventory=partnerInventory({...empty,
    catalogVerticals:[{id:'tours',group:'experiences',isActive:true},{id:'hidden',group:'services',isActive:false}] as CatalogVertical[],
    catalogOfferings:[
      {...listing,id:'tour',verticalId:'tours',approvalStatus:'pending'},
      {...listing,id:'tour2',verticalId:'tours',approvalStatus:'rejected'},
      {...listing,id:'hidden',verticalId:'hidden'},
    ] as unknown as CatalogOffering[],
  })
  const result=inventory.activation({...account,track:'experience_operator'})
  assert.deepEqual(result.tasks,['repair','moderate'])
  assert.equal(result.milestone.live,0)
  assert.equal(result.milestone.pending,1)
  assert.equal(result.mismatched[0].key,'catalogOfferings:hidden')
  assert.equal(result.corrections[0].key,'catalogOfferings:tour2')
})

test('cars and yachts use different tracks, only approved charters are eligible for linking',()=>{
  const row={...listing,partnerId:undefined}
  const inventory=partnerInventory({...empty,charters:[
    {...row,id:'car',category:'car'}, {...row,id:'boat',category:'yacht',approvalStatus:'pending'},
    {...row,id:'foreign',category:'yacht',ownerId:'someone'},
    {...row,id:'foreign-pending',category:'yacht',ownerId:'someone',approvalStatus:'pending'},
    {...row,id:'wrong-region',category:'yacht',ownerId:'someone',destinationId:'bali'},
    {...row,id:'assigned',category:'yacht',ownerId:'someone',partnerId:'other'},
  ] as unknown as CharterListing[]})
  const service=inventory.activation({...account,track:'service_provider'})
  const operator={...account,track:'experience_operator' as const}
  const tours=inventory.activation(operator)
  assert.deepEqual(service.tasks,['link'])
  assert.equal(service.listings[0].key,'charters:car')
  assert.equal(canLink(service.listings[0]),true)
  assert.deepEqual(tours.tasks,['moderate'])
  assert.equal(canLink(tours.listings[0]),false)
  assert.deepEqual(inventory.transfers(operator).map(r=>r.key),['charters:foreign'])
  assert.equal(inventory.transfers(account).length,0)
})

test('rank pending applications first, then approved agreements without supply, preserve unknown times and paused status',()=>{
  const inventory=partnerInventory(empty)
  const undecided={...account,status:'pending' as const}
  const sorted=[
    {...account,status:'suspended' as const,id:'hold'},
    account,
    {...undecided,id:'unknown',createdAt:undefined,createdAtText:'2025-01-01'},
    {...undecided,id:'last',createdAt:stamp(2_000_000)},
    {...undecided,id:'first',createdAt:stamp(1_000_000)},
  ].map(inventory.activation).sort(activationOrder)
  assert.deepEqual(sorted.map(r=>r.account.id),['first','last','unknown','resort','hold'])
  assert.equal(sorted[2].appliedAt,undefined)
  assert.deepEqual(sorted.map(r=>r.tasks),[['review'],['review'],['review'],['create'],[]])
})

test('unlinked and pre-existing records are not evidence of time to activation',()=>{
  const inventory=partnerInventory({...empty,propertyComplexes:[
    {...listing,createdAt:stamp(1000)}, {...listing,id:'free',partnerId:undefined},
  ] as unknown as PropertyComplex[]})
  const result=inventory.activation(account)
  assert.equal(result.milestone.minutes,undefined)
  assert.equal(result.milestone.live,1)
  assert.equal(result.milestone.unlinked,1)
  assert.deepEqual(result.tasks,['link','approved'])
})

import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {PartnerActivationCard,PartnerListingPicker} from '../src/components/PartnerActivation'

test('panel distinguishes elapsed time from time to creation and lets a moderator act on open work',()=>{
  const inventory=partnerInventory({...empty,propertyComplexes:[
    {...listing,approvalStatus:'pending'},
  ] as unknown as PropertyComplex[]})
  const card=(now:number)=>renderToStaticMarkup(createElement(PartnerActivationCard,{
    row:inventory.activation(account),now,onOpenModeration:()=>{},
  }))
  const html=card(1_300_000)
  assert.match(html,/С момента заявки · 5 мин/)
  assert.match(html,/создания первого связанного предложения, мин · 2/)
  assert.match(html,/Открыть очередь модерации/)
  assert.match(card(999_999),/Время неизвестно/)
})

test('review never preselects foreign listings and exposes stale or transferred selections for removal',()=>{
  const inventory=partnerInventory({...empty,propertyComplexes:[
    {...listing,id:'foreign',title:'Foreign resort',ownerId:'other',partnerId:undefined},
  ] as unknown as PropertyComplex[]})
  const picker=(selected:string[])=>renderToStaticMarkup(createElement(PartnerListingPicker,{
    listings:[],transfers:()=>inventory.transfers(account),selected,onChange:()=>{},
  }))
  assert.doesNotMatch(picker([]),/Foreign resort/)
  assert.match(picker(['properties:foreign']),/Смена владельца/)
  assert.match(picker(['properties:foreign']),/Foreign resort/)
  assert.match(picker(['properties:missing']),/Убрать из выбора/)
})
