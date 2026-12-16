import {test} from 'node:test';
import assert from 'node:assert/strict';
import {flowers} from '../src/data/bangFlowers';
import {selectFlowers,validFlowerRequest} from '../src/domain/flowerSelection';

test('flower examples combine format and inclusive budget without changing source order',()=>{
  assert.deepEqual(selectFlowers(flowers,'bouquet','2200','desc').map(x=>x.priceTHB),[2200,2000]);
  assert.equal(selectFlowers(flowers,'box','3000','').length,0);
  assert.equal(selectFlowers(flowers,'basket','','asc').length,1);
  assert.equal(selectFlowers(flowers,'','','').length,16);
  assert.equal(flowers[0].priceTHB,2000);
});
test('delivery quote needs real local date and nonblank district',()=>{
  const today='2027-02-01';
  assert.ok(validFlowerRequest(today,'Kata',today));
  assert.ok(!validFlowerRequest('2027-01-31','Kata',today));
  assert.ok(!validFlowerRequest('2027-02-29','Kata',today));
  assert.ok(!validFlowerRequest(today,'   ',today));
});
test('flower tags and composition match real examples with inclusive price and multiple alternatives',()=>{
  assert.equal(selectFlowers(flowers,'','','',['roses']).length,6)
  assert.equal(selectFlowers(flowers,'','','',['date','birthday']).length,5)
  assert.equal(selectFlowers(flowers,'bouquet','2000','',['roses']).length,1)
  assert.equal(selectFlowers(flowers,'basket','','',['hydrangea']).length,0)
})
test('flower varieties are alternatives but must match the requested occasion',()=>{
 const rows=['roses wedding','roses birthday','carnations birthday','lily birthday'].map(tag=>({...flowers[0],tagsEn:[tag],composition:[]}))
 assert.deepEqual(selectFlowers(rows,'','','',['roses','carnations','birthday']),rows.slice(1,3))
})
test('ten illustrated styles are quote only and combine sizes with variety and occasion',()=>{
 const styles=flowers.filter(f=>f.bouquetSize)
 assert.equal(styles.length,10)
 assert.ok(styles.every(f=>f.priceTHB===undefined && f.productType==='bouquet'))
 assert.deepEqual(selectFlowers(flowers,'','','',['size-S','tulips','thanks']).map(f=>f.name),['Lemon Light'])
 assert.deepEqual(selectFlowers(flowers,'','','',['size-M','tulips','thanks']),[])
 assert.deepEqual(selectFlowers(flowers,'','99999','',['size-L']),[])
 assert.equal(selectFlowers(flowers,'','','',['size-L']).length,3)
})
