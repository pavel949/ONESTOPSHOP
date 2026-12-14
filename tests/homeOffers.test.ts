import {test} from 'node:test'
import assert from 'node:assert/strict'
import {homeOffers,linkedPromotion,saleCards} from '../src/domain/homeOffers'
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

test('Sales rail links available resale units and keeps exact prices separate from project minimums',()=>{
  const listing={...base,id:'resale',dealModes:['buy_resale'],unitSummaries:[
    {unitId:'sold',availableCount:0,salePrice:1},
    {unitId:'a',availableCount:1,salePrice:110000},
    {unitId:'b',availableCount:1,salePrice:130000},
  ]} as PropertyComplex
  const cards=saleCards([base,listing,{...listing,destinationId:'bali'}],'phuket')
  assert.deepEqual(cards.map(c=>c.unit?.unitId),[undefined,'a','b'])
  assert.equal(cards[2].unit?.salePrice,130000)
})
