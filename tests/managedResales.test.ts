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
