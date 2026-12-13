import test from 'node:test';
import assert from 'node:assert/strict';
import {batchNightRates} from '../src/domain/hostRates';
import {calculateAirbnbStayQuote} from '../src/utils/pricingCalendar';

test('host batch prices reach guest calculation with end-exclusive checkout and deposit outside total',()=>{
  const result=batchNightRates([],['A','B'],'2032-02-28','2032-03-01',110,'edit');
  assert.ok(Array.isArray(result));
  assert.equal(result[0].endDate,'2032-02-29');
  for(const unitId of ['A','B','C']){
    const q=calculateAirbnbStayQuote({checkInDate:'2032-02-28',nights:3,baseNightlyRate:40,guestsCount:1,
      rateCard:{dateOverrides:result,cleaningFee:10,securityDeposit:100},unitId});
    assert.equal(q.totalUsd,unitId==='C'?130:270);
    assert.equal(q.securityDeposit,100);
  }
});
test('batch updates do not reopen dates or partially save',()=>{
  const row={id:'1',startDate:'2032-02-28',endDate:'2032-02-29',unitId:'B',blocked:true};
  const change=(price:number,checkout:string)=>batchNightRates([row],['A','B'],'2032-02-28',checkout,price,'test');
  assert.equal(change(110,'2032-03-01'),'overlap');
  assert.equal(change(0,'2032-03-01'),'invalid');
  assert.equal(change(25,'2032-02-28'),'invalid');
  assert.equal(change(25,'2032-02-30'),'invalid');
  assert.ok(Array.isArray(batchNightRates(Array(363).fill(row),['A','B'],'2032-03-01','2032-03-04',25,'test')));
  assert.equal(batchNightRates(Array(364).fill(row),['A','B'],'2032-03-01','2032-03-04',25,'test'),'limit');
});
