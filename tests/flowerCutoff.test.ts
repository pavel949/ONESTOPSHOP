import {test} from 'node:test'
import assert from 'node:assert/strict'
import {enoughFlowerStock,validCutoff,afterFlowerCutoff,flowerStockKey} from '../server/flowerCutoff'
test('local same-day flower cutoff applies on the exact minute, remains optional and never closes tomorrow',()=>{
 const now=new Date('2030-01-01T05:00:00Z')
 for(const bad of [false,12,'5:30','24:00','12:60'])assert.equal(validCutoff(bad),false)
 const closed=(time?:string)=>afterFlowerCutoff('phuket','2030-01-01',time,now)
 assert.equal(closed(),false)
 assert.equal(closed(''),false)
 assert.equal(closed('12:01'),false)
 assert.equal(closed('12:00'),true)
 assert.equal(closed('11:59'),true)
 assert.equal(afterFlowerCutoff('bali','2030-01-01','12:01',now),true)
 assert.equal(afterFlowerCutoff('phuket','2030-01-02','00:00',now),false)
 assert.notEqual(flowerStockKey('o','phuket','catalogOfferings','a'),flowerStockKey('o','phuket','serviceProviders','a'))
})
test('local midnight rejects yesterday and impossible dates even without a supplier cutoff',()=>{
 const now=new Date('2030-02-28T17:00:00Z')
 for(const cutoff of [undefined,'','12:00']){
  for(const date of ['2030-02-28','2030-02-29','2030-04-31',''])assert.equal(afterFlowerCutoff('phuket',date,cutoff,now),true)
  assert.equal(afterFlowerCutoff('phuket','2030-03-01',cutoff,now),false)
 }
})
test('orders respect the lowest flower or bouquet stock and reject corrupt counts',()=>{
 assert.equal(enoughFlowerStock(undefined,2),true)
 assert.equal(enoughFlowerStock({available:2},2),true)
 assert.equal(enoughFlowerStock({available:1},2),false)
 assert.equal(enoughFlowerStock({available:4,parts:[{free:6,per:3}]},2),true)
 for(const part of [{free:5,per:3},{free:6,per:0},{free:'9',per:2},null])
  assert.equal(enoughFlowerStock({available:4,parts:[{free:10,per:1},part]},2),false)
})
