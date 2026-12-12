import { test } from 'node:test';
import assert from 'node:assert/strict';
import {refundProof} from '../server/refundProof';
const refund = {id:'re_test', payment_intent:'pi_example', currency:'usd', amount:1350, status:'succeeded',metadata:{invoiceId:'inv'}};
const check = (data:unknown) => refundProof(data,'pi_example',1350,'inv');
test('Only completed Stripe refunds are confirmed',()=>{
  assert.equal(check(refund)?.confirmed,true);
  for(const status of ['pending','failed','canceled','requires_action',undefined])
    assert.equal(check({...refund,status})?.confirmed,false);
});
test('Reject refund proof for a different invoice, payment, amount or currency',()=>{
  for(const changes of [{metadata:{}},{id:'x'},{amount:1351},{currency:'thb'},{payment_intent:'pi_other'}])
    assert.equal(check({...refund,...changes}),null);
});
