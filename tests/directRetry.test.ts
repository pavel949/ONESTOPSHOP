import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retryDirectWrite} from '../server/directOrder';

test('transient commit errors retry, but a confirmed inventory conflict stops the write', async()=>{
  let attempts=0;
  await assert.rejects(retryDirectWrite(async()=>{
    if(++attempts===1) throw {code:13};
    throw new Error('occupied');
  }),/occupied/);
  assert.equal(attempts,2);
});
test('unknown settlement is never converted to a confirmed conflict',async()=>{
  let attempts=0;
  await assert.rejects(retryDirectWrite(async()=>{
    attempts++;
    throw Object.assign(new Error('unavailable'),{code:14});
  }),{code:14});
  assert.equal(attempts,3);
});
test('replay resolves an already committed order',async()=>{
  let attempts=0;
  const order=await retryDirectWrite(async()=>{
    if(++attempts<=2) throw {code:4};
    return {id:'same',duplicate:true};
  });
  assert.deepEqual(order,{id:'same',duplicate:true});
});
