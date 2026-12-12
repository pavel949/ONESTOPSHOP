import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stripeConfig} from '../server/cardConfig';
const env = {NODE_ENV:'production', APP_URL:'https://shop.example.org/', STRIPE_SECRET_KEY:'sk_'+'live_'+'a'.repeat(25), STRIPE_WEBHOOK_SECRET:'whsec_'+'b'.repeat(30)};
test('Card checkout needs a complete configuration, with a canonical origin',()=>{
  assert.equal(stripeConfig(env)?.origin,'https://shop.example.org');
  for(const name of Object.keys(env)) assert.equal(stripeConfig({...env,[name]:''}),null);
  for(const APP_URL of ['invalid','http://shop.example.org','https://localhost','https://127.0.0.1','https://me@shop.example.org','https://shop.example.org/path','https://shop.example.org/?a=b'])
    assert.equal(stripeConfig({...env,APP_URL}),null);
});
test('Live Stripe never runs alongside emulator or simulation settings',()=>{
  for(const field of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST','ALLOW_SIMULATED_PAYMENTS'])
    assert.equal(stripeConfig({...env,[field]:'true'}),null);
  assert.ok(stripeConfig({...env, NODE_ENV:'development', STRIPE_SECRET_KEY:'sk_'+'test_'+'a'.repeat(25)}));
});
