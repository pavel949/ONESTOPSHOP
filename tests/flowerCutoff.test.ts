import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validCutoff,afterFlowerCutoff,flowerStockKey} from '../server/flowerCutoff'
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
