import {test} from 'node:test'
import assert from 'node:assert/strict'
import {showcase,saleSlice} from '../src/domain/projectShowcase'
test('off-plan, operating and rental picks are independent',()=>{
 const rows=showcase('phuket',[],()=>undefined,{})
 assert.equal(rows.filter(r=>r.rent).length,4)
 assert.deepEqual(rows.filter(r=>r.offPlan).map(r=>/sudara/i.test(r.title)),[true])
 assert.equal(rows.find(r=>r.id==='layantara-villa-resort')?.operating,true)
 const id=rows.find(r=>r.offPlan)!.id
 assert.equal(showcase('phuket',[],()=>undefined,{[id]:{operating:true,offPlan:true}}).some(r=>r.offPlan),false)
})
test('mixed stock needs explicit classification and excludes unavailable units',()=>{
 const p:any={dealModes:['buy_new','buy_assignment'],unitSummaries:[{unitId:'A',salePrice:100,availableCount:1},{unitId:'B',salePrice:50,availableCount:0}]}
 const settings={saleKinds:{A:'buy_assignment',B:'buy_new'}}
 assert.equal(saleSlice(p,'buy_new',settings),undefined)
 assert.equal(saleSlice(p,'buy_assignment'),undefined)
 assert.equal(saleSlice(p,'buy_assignment',settings)?.minSalePrice,100)
})
import {eligibleSales,unitSaleMode} from '../src/domain/projectShowcase'
test('one mixed project preserves offer type and removes unavailable or unclassified units from quoted minima',()=>{
 const p:any={dealModes:['buy_new','buy_assignment','buy_resale'],minSalePrice:1,unitSummaries:['A','B','C','D','E'].map((unitId,i)=>({unitId,availableCount:i===4?0:1,salePrice:110-i*10}))}
 const setting={saleKinds:{A:'buy_new',B:'buy_assignment',C:'buy_resale',E:'buy_new'}}
 const offers=eligibleSales(p,setting)
 assert.equal(offers.minSalePrice,90)
 assert.deepEqual(offers.unitSummaries.map(u=>u.unitId),['A','B','C'])
 assert.equal(unitSaleMode(p,'D',setting),undefined)
 for(const [i,mode] of p.dealModes.entries()){
   const slice=saleSlice(p,mode,setting)!
   assert.equal(slice.minSalePrice,110-i*10)
   assert.equal(unitSaleMode(p,slice.unitSummaries[0].unitId,setting),mode)
 }
 assert.equal(p.unitSummaries.length,5)
})
