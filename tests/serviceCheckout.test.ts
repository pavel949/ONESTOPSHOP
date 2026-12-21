import test from 'node:test'
import assert from 'node:assert/strict'
import {providerTariff,serviceTerms,selectedServiceDate} from '../src/domain/serviceCheckout'
import type {ServiceProvider,CatalogOffering} from '../src/types'

test('direct orders and HKT transfer start with a valid destination-local search day only',()=>{
  const today='2028-02-28'
  for(const day of [today,'2028-02-29','2028-03-01'])assert.equal(selectedServiceDate(day,today),day)
  for(const day of ['','2028-02-27','2028-02-30','2028-2-29','2028-14-01'])assert.equal(selectedServiceDate(day,today),'')
})
test('provider intake never substitutes sample prices or overwrites the billing unit',()=>{
  for(const amount of ['','0','1.5','-1','100001','1e3'])assert.equal(providerTariff(amount,'hour'),null)
  for(const label of ['','  ','$60 / hour','฿500','55'])assert.equal(providerTariff('20',label),null)
  assert.deepEqual(providerTariff('100000','  เที่ยว '),{priceAmount:100000,priceRate:'$100000 / เที่ยว'})
  assert.deepEqual(providerTariff('20','2 часа'),{priceAmount:20,priceRate:'$20 / 2 часа'})
})
test('same amount cannot silently switch supplier, duration, capacity, or billing basis',()=>{
  const row={destinationId:'phuket',ownerId:'owner',partnerId:'partner',priceAmount:30,approvalStatus:'approved'}
  const provider={...row,category:'cleaning',priceRate:'$30 / session'} as ServiceProvider
  const offer={...row,verticalId:'flowers',durationLabel:'2h',capacity:2,pricingUnit:'per_person'} as CatalogOffering
  for(const change of [{priceRate:'$30 / hour'},{partnerId:'partner2'},{approvalStatus:'pending'},{priceAmount:40}] as const)
    assert.notEqual(serviceTerms(provider),serviceTerms({...provider,...change} as ServiceProvider))
  for(const change of [{verticalId:'cars'},{durationLabel:'1h'},{pricingUnit:'per_day'},{capacity:4},{managedByInHouseTeam:true}] as const)
    assert.notEqual(serviceTerms(offer),serviceTerms({...offer,...change} as CatalogOffering))
  assert.equal(serviceTerms(offer),serviceTerms({...offer,description:'new copy'}))
})

import {needsVehicleQuote} from '../src/domain/serviceCheckout'
import {servicePath} from '../src/domain/marketTree'
import {fulfilmentKind} from '../src/domain/serviceFulfilment'
test('cars, scooters and bikes without rental checkout must quote instead of charging one service day',()=>{
  for(const offerType of ['rental','scooter','motorbike']){
    const path=servicePath({category:'auto_rental',offerType} as ServiceProvider)
    assert.equal(needsVehicleQuote(fulfilmentKind(path[0].id),false),true)
    assert.equal(needsVehicleQuote(fulfilmentKind(path[0].id),true),false)
  }
  assert.equal(needsVehicleQuote('flowers',false),false)
  assert.equal(needsVehicleQuote('service',false),false)
})
