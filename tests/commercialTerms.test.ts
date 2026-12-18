import {test} from 'node:test'
import assert from 'node:assert/strict'
import {freezeDeal,priceDeal,quoteDeal,readCommercialTerms,resolveTerms,type CommercialTerms} from '../src/domain/commercialTerms'

// Synthetic terms. Amounts are minor units of the terms' currency.
const markup:CommercialTerms={id:'t_markup',version:1,supplierId:'sup_a',currency:'THB',effectiveFrom:'2030-01-01',effectiveTo:null,
 model:{basis:'net_plus',share:{percentBp:2000}},fees:[],collectedBy:'platform',settlementDays:7,role:'agent'}
const commission:CommercialTerms={...markup,id:'t_commission',supplierId:'sup_b',model:{basis:'gross_minus',share:{percentBp:1500}},collectedBy:'supplier'}

test('plan fixtures: net 10 000 + 20% and 15% of 12 000 are different contracts with different revenue',()=>{
 assert.deepEqual(priceDeal(markup.model,10000),{guestTotalMinor:12000,supplierPayableMinor:10000,platformRevenueMinor:2000})
 assert.deepEqual(priceDeal(commission.model,12000),{guestTotalMinor:12000,supplierPayableMinor:10200,platformRevenueMinor:1800})
})
test('revenue is the share, never the gross, and who collects decides who owes whom',()=>{
 const a=quoteDeal(markup,10000)
 assert.equal(a.platformRevenueMinor,2000)
 assert.deepEqual([a.payableToSupplierMinor,a.receivableFromSupplierMinor],[10000,0])
 const b=quoteDeal(commission,12000)
 assert.deepEqual([b.payableToSupplierMinor,b.receivableFromSupplierMinor],[0,1800])
})
test('transfer 40% on whole baht rounds the guest price up',()=>{
 const t={basis:'net_plus' as const,share:{percentBp:4000}}
 assert.equal(priceDeal(t,700).guestTotalMinor,980)
 assert.equal(priceDeal(t,333).guestTotalMinor,467)
 assert.equal(priceDeal({...t,roundUpTo:100},33300).guestTotalMinor,46700)
 assert.equal(priceDeal({...t,roundUpTo:100},33350).guestTotalMinor,46700)
})
test('fixed shares, quantities and fees keep guest = supplier + revenue',()=>{
 assert.deepEqual(priceDeal({basis:'net_plus',share:{fixedMinor:500,per:'unit'}},3000,3),{guestTotalMinor:10500,supplierPayableMinor:9000,platformRevenueMinor:1500})
 assert.deepEqual(priceDeal({basis:'gross_minus',share:{fixedMinor:1000,per:'operation'}},5000,2),{guestTotalMinor:10000,supplierPayableMinor:9000,platformRevenueMinor:1000})
 const fees=[{code:'delivery',amountMinor:500,per:'operation' as const,to:'supplier' as const},{code:'service',amountMinor:200,per:'operation' as const,to:'platform' as const}]
 // Supplier delivery takes the same 20% markup; our service fee is all revenue.
 assert.deepEqual(priceDeal(markup.model,10000,1,fees),{guestTotalMinor:12800,supplierPayableMinor:10500,platformRevenueMinor:2300})
 for(const n of [1,7,33,999,12345,98765]){
  for(const model of [markup.model,commission.model,{basis:'net_plus' as const,share:{percentBp:1234},roundUpTo:100}]){
   const p=priceDeal(model,n,3,fees)
   assert.equal(p.guestTotalMinor,p.supplierPayableMinor+p.platformRevenueMinor)
  }
 }
 assert.throws(()=>priceDeal({basis:'gross_minus',share:{fixedMinor:6000,per:'operation'}},5000))
 assert.throws(()=>priceDeal(markup.model,10.5))
 assert.throws(()=>priceDeal(markup.model,100,0))
})
test('invalid terms are refused, so markup and commission cannot both apply',()=>{
 assert.deepEqual(readCommercialTerms(markup),markup)
 const {role:_,...legacy}=markup
 assert.equal(readCommercialTerms(legacy).role,'agent','agent unless the terms say otherwise')
 assert.equal(quoteDeal(markup,10000).role,'agent')
 for(const bad of [
  {...markup,model:{basis:'net_plus',share:{percentBp:2000,fixedMinor:100,per:'operation'}}},
  {...markup,model:{basis:'both',share:{percentBp:2000}}},
  {...markup,model:{basis:'gross_minus',share:{percentBp:10001}}},
  {...markup,model:{basis:'gross_minus',share:{percentBp:1000},roundUpTo:100}},
  {...markup,model:{basis:'net_plus',share:{percentBp:20.5}}},
  {...markup,currency:'thb'},{...markup,effectiveTo:'2029-12-31'},{...markup,version:0},
  {...markup,collectedBy:'guest'},{...markup,role:'reseller'},{...markup,fees:[{code:'x',amountMinor:-1,per:'operation',to:'supplier'}]},
 ])assert.throws(()=>readCommercialTerms(bad),JSON.stringify(bad))
})
test('a new version applies to new dates only and never rewrites a frozen snapshot',()=>{
 const v1={...markup,effectiveTo:'2030-06-30'}
 const v2={...markup,version:2,effectiveFrom:'2030-07-01',model:{basis:'net_plus' as const,share:{percentBp:3000}}}
 const offer={...commission,id:'t_offer',supplierId:'sup_a',offerId:'villa_1'}
 const all=[v1,v2,offer]
 assert.equal(resolveTerms(all,'sup_a',undefined,'2030-06-30')?.version,1)
 assert.equal(resolveTerms(all,'sup_a',undefined,'2030-07-01')?.version,2)
 assert.equal(resolveTerms(all,'sup_a','villa_1','2030-07-01')?.id,'t_offer')
 assert.equal(resolveTerms(all,'sup_a','villa_9','2030-07-01')?.id,markup.id)
 assert.equal(resolveTerms(all,'sup_c',undefined,'2030-07-01'),undefined)
 assert.throws(()=>resolveTerms([v1,{...v2,effectiveFrom:'2030-06-01'}],'sup_a',undefined,'2030-06-15'))
 const snapshot=freezeDeal(v1,10000,1,'2030-06-30',new Date('2030-06-01T00:00:00Z'))
 const stored=structuredClone(snapshot)
 const later=freezeDeal(v2,10000,1,'2030-07-01')
 assert.equal(later.platformRevenueMinor,3000)
 assert.deepEqual(snapshot,stored)
 assert.deepEqual([snapshot.termsVersion,snapshot.platformRevenueMinor,snapshot.guestTotalMinor],[1,2000,12000])
})
import {guestNight} from '../src/domain/layantaraTerms'
import {guestFare} from '../src/domain/transferTerms'
test('Layantara and transfer prices come from the same engine without changing existing prices',()=>{
 for(const markup of [0,15,20,40])for(let net=1;net<60000;net+=13){
  assert.equal(guestNight(markup,net),Math.round(net*(100+markup)/100))
  assert.equal(guestFare({markupPercent:markup},net),Math.ceil(net*(100+markup)/100))
 }
 assert.equal(guestNight(null,1000),null)
 assert.equal(guestNight(20,756000),907200)
})

test('commission included in the price, on top of it, or grossed up from a known net',()=>{
 // Included: guest price 10 000 with 15% inside → supplier 8 500, us 1 500.
 assert.deepEqual(priceDeal({basis:'gross_minus',share:{percentBp:1500}},10000),{guestTotalMinor:10000,supplierPayableMinor:8500,platformRevenueMinor:1500})
 // On top: supplier price 8 500 + 15% → guest 9 775, us 1 275.
 assert.deepEqual(priceDeal({basis:'net_plus',share:{percentBp:1500}},8500),{guestTotalMinor:9775,supplierPayableMinor:8500,platformRevenueMinor:1275})
 // Only the net is known: 8 500 / (1 − 0.15) = 10 000, so 15% of the guest price is ours.
 assert.deepEqual(priceDeal({basis:'net_grossup',share:{percentBp:1500}},8500),{guestTotalMinor:10000,supplierPayableMinor:8500,platformRevenueMinor:1500})
 // 10 000 / 0.8 = 12 500; a net that does not divide evenly rounds the guest price up, never our share down.
 assert.equal(priceDeal({basis:'net_grossup',share:{percentBp:2000}},10000).guestTotalMinor,12500)
 assert.equal(priceDeal({basis:'net_grossup',share:{percentBp:1500}},700).guestTotalMinor,824)
 assert.equal(priceDeal({basis:'net_grossup',share:{percentBp:1500},roundUpTo:100},70000).guestTotalMinor,82400)
 for(let net=1;net<20000;net+=37){
  const p=priceDeal({basis:'net_grossup',share:{percentBp:1500}},net)
  assert.ok(p.platformRevenueMinor*10000>=p.guestTotalMinor*1500,'share is at least 15% of the guest price')
  assert.ok((p.platformRevenueMinor-1)*10000<(p.guestTotalMinor-1)*1500,'and the guest price is the smallest that gives it')
 }
 for(const bad of [{basis:'net_grossup',share:{percentBp:10000}},{basis:'net_grossup',share:{fixedMinor:100,per:'operation'}},{basis:'gross_minus',share:{percentBp:1500},roundUpTo:100}])
  assert.throws(()=>readCommercialTerms({...markup,model:bad}),JSON.stringify(bad))
})
