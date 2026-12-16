import assert from 'node:assert/strict'
import test from 'node:test'
import {supplyAudit,type SupplyInput} from '../src/domain/supplyAudit'
test('Coverage separates approval from inventory, scopes regions, deduplicates listings and owners',()=>{
 const base={id:'a',ownerId:'p',area:'Kata',destinationId:'phuket',approvalStatus:'approved',verticalId:'tour'}
 const data={destinationId:'phuket',catalogVerticals:[{id:'tour',isActive:true},{id:'closed',isActive:false}],
 catalogOfferings:[base,base,{...base,id:'b'},{...base,id:'c',area:'Patong',approvalStatus:'pending'},{...base,id:'d',destinationId:'bali'},{...base,id:'e',verticalId:'closed'}],
 propertyComplexes:[{...base,dealModes:['rent_short','rent_long','buy_resale']}],providers:[],charters:[]} as unknown as SupplyInput
 const {rows}=supplyAudit(data)
 assert.deepEqual(rows.find(r=>r.key==='catalog:tour'),{key:'catalog:tour',approved:2,pending:1,owners:1,unassigned:0})
 assert.equal(rows.some(r=>r.key==='catalog:closed'),false)
 assert.deepEqual(rows.filter(r=>r.key.startsWith('housing:')).map(r=>r.approved),[1,1])
 assert.equal(supplyAudit(data,'Kata').rows.find(r=>r.key==='catalog:tour')?.pending,0)
})
