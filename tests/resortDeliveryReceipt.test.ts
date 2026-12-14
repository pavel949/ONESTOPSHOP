import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deliveryReceipt,retryWindow} from '../server/resortDeliveryReceipt';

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

test('throttled chat does not postpone email or CRM and manual retries cannot bypass a provider hold',()=>{
  const now=100000;
  const row={next:now+60000,lastAttempt:now-31000,chatRetryAt:now+900000,bell:true,attempt:0};
  assert.deepEqual(retryWindow(row,now),{next:now+60000,canRetry:true});
  assert.deepEqual(retryWindow({...row,email:true},now),{next:row.chatRetryAt,canRetry:false});
  assert.deepEqual(retryWindow({...row,email:true,bell:false},now),{next:now+60000,canRetry:true});
  assert.ok(!retryWindow({...row,lease:'active'},now).canRetry);
  assert.ok(!retryWindow({...row,lastAttempt:now-10000},now).canRetry);
  assert.deepEqual(retryWindow({...row,email:true,chatStatus:'disabled'},now),{next:null,canRetry:false});
  assert.deepEqual(retryWindow({...row,email:true,telegram:true},now),{next:null,canRetry:false});
});
