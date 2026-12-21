import test from 'node:test'
import assert from 'node:assert/strict'
import {EMPTY_BUY_CRITERIA} from '../src/domain/buySearch'
import {existsSync} from 'node:fs'
import {managedPortfolio} from '../src/data/managedPortfolio'
import {managedResales,availableResales,matchesManagedResale} from '../src/domain/managedResales'
import {residenceOffers} from '../src/domain/residenceOffers'
import type {ProjectRow} from '../src/domain/projectShowcase'

const heritage='the-title-heritage-bang-tao'
const capri='capri-residence-bang-tao'
test('owner portfolio keeps 15 rentals and one numberless sale, all leasehold',()=>{
  assert.equal(managedPortfolio.length,16)
  assert.equal(new Set(managedPortfolio.map(u=>u.id)).size,16)
  assert(managedPortfolio.every(u=>u.ownershipType==='leasehold'))
  assert.deepEqual(managedResales.map(u=>[u.project,u.label,u.salePriceTHB,u.dealMode]),[
    [heritage,'H608',5300000,'buy_resale'],[capri,null,4800000,'buy_resale']])
  assert.equal(managedResales[1].sqm,undefined)
  assert(managedResales.every(u=>u.images.length>0&&u.images.every(img=>existsSync('public'+img))))
  assert.deepEqual(residenceOffers(heritage),{rent:4,sale:1})
  assert.deepEqual(residenceOffers(capri),{rent:0,sale:1})
})
test('the linked online unit replaces built-in resale, even when no longer available',()=>{
  const row={id:heritage,key:'remote',visible:true,p:{unitSummaries:[{unitId:'external',unitCode:'H608',name:'H608',salePrice:123000,availableCount:0}],dealModes:['buy_resale']}} as ProjectRow
  assert.deepEqual(availableResales([row]).map(u=>u.project),[capri])
  assert.deepEqual(residenceOffers(heritage,row.p),{rent:4,sale:0})
})

test('identical resale filters on home and marketplace isolate each sale from assignments',()=>{
  for(const [query,label] of [['Капри',null],['H608','H608'],['heritage','H608']] as const){
    const hits=managedResales.filter(u=>matchesManagedResale(u,query,{...EMPTY_BUY_CRITERIA,kinds:['resale']}))
    assert.equal(hits.length,1)
    assert.equal(hits[0].label,label)
  }
  for(const kind of ['new_build','assignment'] as const){
    assert(!managedResales.some(u=>matchesManagedResale(u,'',{...EMPTY_BUY_CRITERIA,kinds:[kind]})))
  }
})

test('staff can withdraw one managed sale without hiding its rental or another project',()=>{
 const row={id:heritage,key:heritage,visible:true,setting:{withdrawnResales:['H608']}} as ProjectRow
 assert.deepEqual(availableResales([row]).map(s=>s.project),[capri])
 assert.deepEqual(residenceOffers(heritage,undefined,row.setting.withdrawnResales),{rent:4,sale:0})
 assert.equal(availableResales([{...row,setting:{withdrawnResales:[]}}]).length,2)
})

import {residenceSaleSummary} from '../src/domain/residenceOffers'
import {buildContactMessage} from '../src/domain/contactLinks'

test('a stay page shows what can be bought in the same residence, priced from the same records',()=>{
  // Built-in resale: 5,300,000 THB at 32 THB per USD.
  assert.deepEqual(residenceSaleSummary(heritage,32),{count:1,fromUsd:5300000/32})
  // A residence with only rentals invites the guest to hear about launches instead of inventing a price.
  assert.deepEqual(residenceSaleSummary('the-base-cherngtalay',32),{count:0,fromUsd:null})
  // Live directory units (priced in USD) join the count and the lowest price.
  const live={dealModes:['buy_resale'],unitSummaries:[
    {unitId:'a',name:'A1',salePrice:120000,availableCount:2},
    {unitId:'b',name:'B1',salePrice:0,availableCount:1},
  ]} as any
  assert.deepEqual(residenceSaleSummary(heritage,32,live),{count:3,fromUsd:120000})
  // A withdrawn resale disappears from both.
  assert.deepEqual(residenceSaleSummary(heritage,32,undefined,['H608']),{count:0,fromUsd:null})
})

test('the buy message names the stay and asks about prices, launches and discounts',()=>{
  const ru=buildContactMessage({projectCode:heritage,projectTitle:'The Title Heritage',unitName:'H402',lang:'ru',intent:'buy'})
  assert.match(ru,/Смотрю аренду: \[the-title-heritage-bang-tao\] The Title Heritage — H402/)
  assert.match(ru,/покупке в этом комплексе/)
  assert.match(buildContactMessage({projectCode:'C',projectTitle:'T',lang:'en',intent:'buy'}),/buying in this residence/)
  assert.match(buildContactMessage({projectCode:'C',projectTitle:'T',lang:'en'}),/^Hello! I would like to know more/)
})

import {buildAdminTelegramUrl,TELEGRAM_HANDLE} from '../src/utils/contactRouting'
test('Telegram opens the team account by username, not by phone number',()=>{
  assert.equal(TELEGRAM_HANDLE,'pavel_ignatev_phuket')
  assert.ok(buildAdminTelegramUrl('Hi').startsWith('https://t.me/pavel_ignatev_phuket?text=Hi'))
})
