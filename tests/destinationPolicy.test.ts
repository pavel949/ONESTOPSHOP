import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultPolicy, policyFor, publicPartner, publicPaymentMethod, PUBLIC_PARTNER_KEYS, PUBLIC_PAYMENT_KEYS, regionalCurrencies, validPolicy, validateDestination } from '../src/domain/destinationPolicy';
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
test('duplicate partner id, negative response time and negative visa fees fail before writes',()=>{
  const partner = phuket.partners[0];
  assert.throws(()=>validateDestination({...phuket,partners:[partner,partner]}));
  assert.throws(()=>validateDestination({...phuket,partners:[{...partner,slaResponseMin:-1}]}));
  assert.throws(()=>validateDestination({...phuket,visas:[{...phuket.visas[0],costUsd:-1}]}));
});

test('the public destination document never carries commission or contract terms',()=>{
  // destinations/{id} is listable by anyone; rates live in server-only commercialTerms.
  for(const d of SEED_DESTINATIONS){
    for(const p of d.partners) assert.deepEqual(Object.keys(p).sort(),[...PUBLIC_PARTNER_KEYS].sort(),d.id+' partner '+p.id);
    for(const m of d.paymentMethods) assert.deepEqual(Object.keys(m).sort(),[...PUBLIC_PAYMENT_KEYS].sort(),d.id+' payment '+m.id);
  }
  const legacyPartner = {...phuket.partners[0],commissionRate:0.12,payoutIban:'TH00'} as any;
  const legacyPayment = {...phuket.paymentMethods[0],commissionRate:0.015} as any;
  assert.deepEqual(Object.keys(publicPartner(legacyPartner)).sort(),[...PUBLIC_PARTNER_KEYS].sort());
  assert.deepEqual(Object.keys(publicPaymentMethod(legacyPayment)).sort(),[...PUBLIC_PAYMENT_KEYS].sort());
});

test('the scrub plan removes non-public partner and payment keys and reports names, not values',async()=>{
  const { planScrub } = await import('../scripts/scrubDestinationTerms');
  const legacy = { id:'phuket', data:{ entrySchema:undefined,
    partners:[{id:'p1',name:'Legal',category:'legal',commissionRate:0.12,slaResponseMin:15}],
    paymentMethods:[{id:'pp',name:'PromptPay',type:'qr',provider:'Bank',settlementTime:'T+0',commissionRate:0.005,escrowSla:'Validated'},
      {id:'wise_escrow',name:'Wise Escrow Transfer',type:'escrow',provider:'Wise',settlementTime:'Instant'}] } };
  const clean = { id:'samui', data:{ entrySchema:2, partners:[{id:'p',name:'N',category:'visa',slaResponseMin:1}], paymentMethods:[{id:'c',name:'Card',type:'card',provider:'S',settlementTime:'T+2'}] } };
  const plan = planScrub([legacy, clean]);
  assert.equal(plan.length,1);
  assert.deepEqual(plan[0].removed,{partners:['commissionRate'],paymentMethods:['commissionRate','escrowSla']});
  assert.deepEqual(plan[0].droppedPayments,['wise_escrow']);
  assert.deepEqual(plan[0].paymentMethods,[{id:'pp',name:'PromptPay',type:'qr',provider:'Bank',settlementTime:'T+0'}]);
  assert.equal(plan[0].markerMissing,true);
  assert.deepEqual(plan[0].partners,[{id:'p1',name:'Legal',category:'legal',slaResponseMin:15}]);
  assert.ok(!JSON.stringify(plan[0].removed).includes('0.12'));
});

test('destinations offer no escrow payment type and make no escrow promise',()=>{
  assert.throws(()=>validateDestination({...phuket,paymentMethods:[{...phuket.paymentMethods[0],type:'escrow' as any}]}),/payment method type/);
  assert.ok(!/escrow/i.test(JSON.stringify(SEED_DESTINATIONS)));
});
