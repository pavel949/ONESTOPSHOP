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
