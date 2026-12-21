import test from 'node:test'
import assert from 'node:assert/strict'
import {directoryRow, developerNames} from '../src/domain/directoryPresentation'
const row:any={visible:true,developerId:'dev',setting:{saleKinds:{A:'buy_new'}},p:{dealModes:['buy_new','buy_assignment','rent_short'],unitSummaries:[{unitId:'A',salePrice:100,availableCount:1,pricePerNight:10},{unitId:'B',salePrice:1,availableCount:1},{unitId:'C',pricePerNight:1,availableCount:0}]}}
test('directory omits stale, unavailable and ambiguous quotes',()=>{
 assert.equal(directoryRow(row,true).salePrice,100)
 assert.equal(directoryRow(row,true).nightPrice,10)
 assert.equal(directoryRow(row,false).salePrice,0)
 assert.equal(directoryRow(row,false).nightPrice,0)
 assert.equal(directoryRow({...row,setting:{}},true).sale,false)
})
test('unknown and draft developer IDs do not create public cards',()=>{
 assert.equal(developerNames([row],[]).size,0)
 const d:any={id:'dev',name:'Developer',status:'draft'}
 assert.equal(developerNames([row],[d]).size,0)
 assert.equal(developerNames([row],[{...d,status:'published'}]).get('dev'),d.name)
})

import {buildFloor,buildOffers} from '../src/domain/directoryPresentation'
const mixed={
 ...row,eligible:true,offPlan:true,
 setting:{saleKinds:{A:'buy_new',B:'buy_assignment',C:'buy_assignment',D:'buy_resale',E:'buy_assignment'}},
 p:{dealModes:['buy_new','buy_assignment','buy_resale'],unitSummaries:[
  {unitId:'A',salePrice:100,availableCount:2},{unitId:'B',salePrice:90,availableCount:1},
  {unitId:'C',salePrice:80,availableCount:2},{unitId:'D',salePrice:40,availableCount:1},
  {unitId:'E',salePrice:20,availableCount:0},{unitId:'F',salePrice:5,availableCount:1}
 ]}
}
test('off-plan channels count only classified available stock, exclude resale and compare relevant floors',()=>{
 const offers=buildOffers(mixed,true)
 assert.deepEqual(offers,{developer:{count:2,from:100},assignment:{count:3,from:80}})
 assert.equal(buildFloor(offers,'all'),80)
 assert.equal(buildFloor(offers,'developer'),100)
 assert.equal(buildFloor(offers,'assignment'),80)
 assert.equal(directoryRow(mixed,true).assignment,true)
})
test('hidden, completed and stale projects cannot advertise off-plan inventory',()=>{
 for(const patch of [{eligible:false},{visible:false},{offPlan:false},{operating:true},{completed:true}]){
   assert.equal(buildFloor(buildOffers({...mixed,...patch},true),'all'),0)
 }
 assert.equal(directoryRow(mixed,false).assignment,false)
 assert.equal(buildFloor(buildOffers(mixed,false),'all'),0)
})
test('a published single-channel project floor has no invented availability count',()=>{
 const offers=buildOffers({...mixed,p:{dealModes:['buy_new'],minSalePrice:99}},true)
 assert.equal(offers.developer?.from,99)
 assert.equal(offers.developer?.count,undefined)
 assert.equal(buildFloor(offers,'assignment'),0)
})

import {developmentUnits} from '../src/domain/developmentInventory'
import {getThbPerUsd} from '../src/domain/seasonRules'
test('owner assignment and registry mirrors share one physical lot, price and source',()=>{
 const project:any={...mixed.p,id:'tower',unitSummaries:[
   {unitId:'A',unitCode:'A101',salePrice:100000,availableCount:1},
   {unitId:'B',unitCode:'B202',salePrice:150000,availableCount:1}
 ]}
 const primary={propertyId:'tower',id:'A',unitCode:'A101',status:'available',offers:[{mode:'sale',kind:'new',price:100000}]}
 const second={...primary,id:'B',unitCode:'B202'}
 const manager={...second,id:'ad',unitCode:' b202 ',physicalUnitId:'B',approvalStatus:'approved',offers:[{mode:'sale',kind:'assignment',price:4140000}]}
 const stock:any={buildings:[],units:[primary,second],listings:[manager,{...manager,id:'duplicate'},{...manager,id:'fake',approvalStatus:'pending',unitCode:'D',physicalUnitId:undefined}]}
 const offers=buildOffers({...mixed,p:project},true,stock)
 assert.deepEqual(offers,{developer:{count:1,from:100000},assignment:{count:1,from:4140000/getThbPerUsd()}})
 const lots=developmentUnits(project,mixed.setting,stock)
 assert.equal(lots.length,2)
 assert.equal(lots.find(u=>u.kind==='assignment')?.priceTHB,4140000)
 stock.units[1]={...second,status:'sold'}
 assert.equal(buildOffers({...mixed,p:project},true,stock).assignment,undefined)
 assert.deepEqual(developmentUnits(project,mixed.setting,stock).map(u=>u.id),['A'])
})
test('a project-level assignment floor cannot create an apartment for sale',()=>{
 assert.equal(buildOffers({...mixed,p:{dealModes:['buy_assignment'],minSalePrice:1}},true).assignment,undefined)
})
