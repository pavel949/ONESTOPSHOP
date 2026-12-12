import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPolicy, policyFor, regionalCurrencies, validPolicy, validateDestination } from '../src/domain/destinationPolicy';
import { SEED_DESTINATIONS } from '../src/data/seedCatalog';

const phuket = SEED_DESTINATIONS.find(d=>d.id==='phuket')!;
test('Phuket has visas, regional directory, THB and USD, no assumed legal minimum',()=>{
  assert.ok(phuket.visas.length && phuket.partners.length);
  const policy = policyFor(phuket);
  assert.equal(policy.str.status,'review');
  assert.equal(policy.str.minimumNights,null);
  assert.deepEqual(policy.payments,{localCurrency:'THB',presentment:['THB','USD'],settlement:'USD'});
  SEED_DESTINATIONS.forEach(validateDestination);
});
test('legacy destinations resolve independently and an empty directory stays empty',()=>{
  const empty = {...phuket,id:'other',policy:undefined,partners:[]};
  validateDestination(empty);
  assert.deepEqual(empty.partners,[]);
  assert.equal(policyFor(empty).visaSource,'');
  assert.deepEqual(policyFor(empty).payments.presentment,['USD']);
  assert.equal(policyFor({...phuket,policy:undefined}).payments.localCurrency,'THB');
});
test('STR decisions need requirements and a secure reference',()=>{
  const p = defaultPolicy('phuket');
  p.str.status = 'restricted';
  assert.equal(validPolicy(p),false);
  p.str.source = 'https://example.test/regulation';
  assert.ok(validPolicy(p));
  p.str.minimumNights = 0;
  assert.equal(validPolicy(p),false);
  assert.equal(policyFor({...phuket,policy:p}).str.status,'review');
});
test('currency preferences only reorder active options, reject duplicate and missing codes',()=>{
  const items = ['EUR','USD','THB'].map(code=>({code}));
  assert.deepEqual(regionalCurrencies(items,phuket).map(i=>i.code),['THB','USD','EUR']);
  assert.deepEqual(regionalCurrencies(items.slice(0,1),phuket),[{code:'EUR'}]);
  for(const codes of [['THB'],['USD'],['USD','THB','USD'],['USD','THB','x']]){
    const p = defaultPolicy('phuket');
    p.payments.presentment = codes;
    assert.equal(validPolicy(p),false);
  }
});
test('invalid partner commission, duplicate id and negative visa fees fail before writes',()=>{
  const partner = phuket.partners[0];
  assert.throws(()=>validateDestination({...phuket,partners:[partner,partner]}));
  assert.throws(()=>validateDestination({...phuket,partners:[{...partner,commissionRate:2}]}));
  assert.throws(()=>validateDestination({...phuket,visas:[{...phuket.visas[0],costUsd:-1}]}));
});
