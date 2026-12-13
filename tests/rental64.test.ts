import test from 'node:test';
import assert from 'node:assert/strict';
import {rentalProblem,fullDuring} from '../src/domain/rentalGuard';
import {buildBookedDatesMap} from '../src/utils/pricingCalendar';
import {localRentalDraft,rentalDraft} from '../src/domain/rentalIntake';
import type {BookingRecord} from '../src/types';

test('renamed unit in leap year, no false match or truncated year',()=>{
  const booking={stayId:'villa',stayTitle:'Villa — Old',unitId:'a',status:'active',durationMonths:12,checkInDate:'2028-01-01'} as BookingRecord;
  const dates=(unitId:string)=>buildBookedDatesMap({propertyId:'villa',unitId,unitName:'New',bookings:[booking]});
  assert.equal(dates('a').size,366);
  assert.equal(dates('b').size,0);
  booking.durationMonths=1;
  booking.checkInDate='2028-01-31';
  assert.equal(dates('a').size,29);
});
test('adjacent stays do not consume two rooms at once',()=>{
  const range={start:'2028-01-01',end:'2028-01-04'};
  const pair=[{...range,end:'2028-01-02'},{...range,start:'2028-01-02'}];
  assert.equal(fullDuring(range,2,pair),false);
  assert.equal(fullDuring(range,2,[...pair,range]),true);
});
test('minimum lease, unit override, locks and exclusive checkout',()=>{
  const unit={availableCount:1,minLeaseMonths:2,availableFrom:'Available Now'};
  const check=(count:number,day:string,unitId='a')=>rentalProblem('2028-01-01',count,'months','a',unit,[{id:'x',startDate:day,endDate:day,blocked:true,unitId}]);
  assert.equal(check(1,'2028-04-01'),'minimum');
  assert.equal(check(2,'2028-02-29'),'closed');
  assert.equal(check(2,'2028-02-29','b'),null);
  assert.equal(check(2,'2028-03-01'),null);
  assert.equal(rentalProblem('2028-01-01',2,'months','a',unit,[],new Set(['2028-02-29'])),'closed');
});
test('intake only copies excerpts, excludes commercial fields',()=>{
  assert.deepEqual(localRentalDraft('Название: Villa\nРайон: Kata'),{title:'Villa',area:'Kata'});
  assert.deepEqual(rentalDraft('Villa',{title:'Villa',price:5,approved:true}),{title:'Villa'});
  assert.equal(rentalDraft('Villa',{title:'Extra'}),null);
});
