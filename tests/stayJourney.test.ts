import test from 'node:test';
import assert from 'node:assert/strict';
import {stayDefaults} from '../src/domain/heroNavigation';

test('Phuket search uses local midnight and restores only coherent stays',()=>{
  const now=new Date('2028-02-28T17:01:00Z');
  const dates=(a?:string,b?:string)=>stayDefaults('phuket',a,b,now);
  assert.deepEqual(dates(),{today:'2028-02-29',from:'2028-03-14',until:'2028-03-21'});
  assert.deepEqual(dates('2028-02-28','2028-04-01'),dates());
  assert.deepEqual(dates('2028-02-30'),dates());
  assert.equal(dates('2028-02-29','2028-03-01').until,'2028-03-01');
  assert.equal(dates('2028-02-29','2028-02-29').until,'2028-03-07');
});
