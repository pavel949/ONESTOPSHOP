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

test('calendar exceptions past 30 preserve satang and resolve recurring conflicts across New Year',()=>{
  const previous = Array.from({length:30},(_,i)=>({
    id:'dec_'+i,unitId:'A',nightlyThb:3000+i,
    startDate:'2031-12-'+String(i+1).padStart(2,'0'),
    endDate:'2031-12-'+String(i+1).padStart(2,'0'),
  }));
  const winter = {id:'winter', annual:true, startDate:'2030-12-31',endDate:'2031-01-01',nightlyThb:4500.25};
  const rules = [...previous,winter];
  const edit = (rows:typeof rules) => batchNightRates(rows,['A'],'2031-12-31','2032-01-02',3712.35,'next','THB');
  assert.equal(edit(rules),'overlap');
  const result=edit([...previous,Object.assign({},winter,{exclusions:[{start:'2031-12-31',end:'2032-01-01'}]})]);
  assert.ok(Array.isArray(result));
  assert.equal(result.length,32);
  const leap=batchNightRates(result,['A'],'2032-02-29','2032-03-01',3100.55,'leap','THB');
  assert.ok(Array.isArray(leap));
  const quote=(checkInDate:string,nights:number)=>calculateAirbnbStayQuote({
    checkInDate,nights,baseNightlyRate:50,guestsCount:1,unitId:'A',rateCard:{dateOverrides:leap},
  }).totalThb;
  assert.equal(quote('2031-12-30',3),10453.70);
  assert.equal(quote('2032-02-29',1),3100.55);
  assert.equal(quote('2032-12-31',2),9000.50);
});
