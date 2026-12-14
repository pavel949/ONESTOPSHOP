import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deliveryReceipt} from '../server/resortDeliveryReceipt';

test('provider acknowledgement requires channel-specific receipt, not HTTP success alone',async()=>{
  const body=(payload:unknown)=>new Response(JSON.stringify(payload));
  assert.deepEqual(await deliveryReceipt('chat',body({ok:true,result:{message_id:8}})),{status:'accepted',id:'8'});
  assert.deepEqual(await deliveryReceipt('mail',body({messageId:'<a@example.test>'})),{status:'accepted',id:'<a@example.test>'});
  for(const response of [body({}),body({messageId:'\nsecret'}),new Response('<html>error</html>')]){
    assert.deepEqual(await deliveryReceipt('mail',response),{status:'missing_acknowledgement'});
  }
  assert.deepEqual(await deliveryReceipt('chat',body({ok:false,description:'secret'})),{status:'rejected'});
  assert.deepEqual(await deliveryReceipt('mail',null),{status:'network_error'});
});
test('provider throttling uses bounded Retry-After windows and never exposes response content',async()=>{
 const now=10000;
 assert.deepEqual(await deliveryReceipt('chat',new Response('{"parameters":{"retry_after":90},"description":"secret"}',{status:429}),now),{status:'http_429',retryAt:100000});
 assert.deepEqual(await deliveryReceipt('mail',new Response('secret',{status:503,headers:{'retry-after':'9999999'}}),now),{status:'http_503',retryAt:86410000});
});
