import {test} from 'node:test'
import assert from 'node:assert/strict'
import {homeOffers,linkedPromotion} from '../src/domain/homeOffers'
import {projectForMarket} from '../src/domain/projectInventory'
import type {PropertyComplex, PlatformPromotion} from '../src/types'

const base={id:'one',destinationId:'phuket',approvalStatus:'approved',dealModes:['rent_long','buy_new'],minPricePerMonth:900,minPricePerNight:10,minSalePrice:99000} as PropertyComplex
test('Only priced local inventory, separate new and resale, no stale nightly rate',()=>{
  const rows=homeOffers([base,{...base,id:'two',dealModes:['buy_resale']},{...base,id:'foreign',destinationId:'bali',rating:5}],'phuket')
  assert.deepEqual(rows.map(r=>[r.lane,r.p.id,r.price]),[['rentals','one',900],['new-developments','one',99000],['resale','two',99000]])
  assert.deepEqual(homeOffers([projectForMarket({...base,unitSummaries:[]})],'phuket'),[])
  assert.deepEqual(homeOffers([{...base,approvalStatus:'pending'} as PropertyComplex],'phuket'),[])
})
test('Promotions need a matching published target in the right section',()=>{
  const market={projects:[base],services:[],tours:[]}
  const promo={targetType:'property',targetId:'one'} as PlatformPromotion
  assert.ok(linkedPromotion(promo,market))
  assert.ok(!linkedPromotion({...promo,targetType:'service'},market))
  assert.ok(!linkedPromotion({...promo,targetId:'removed'},market))
})
