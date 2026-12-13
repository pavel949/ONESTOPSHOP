import test from 'node:test';
import assert from 'node:assert/strict';
import {readIcal,replaceSnapshot} from '../src/domain/ical';
import {unavailableDates} from '../server/calendarExport';
import {rentalProblem} from '../src/domain/rentalGuard';

const today='2028-02-28';
const feed=(...events:string[])=>['BEGIN:VCALENDAR','VERSION:2.0',...events,'END:VCALENDAR',''].join('\r\n');
const event=(start:string,end:string,extra='SUMMARY:Private')=>[
  'BEGIN:VEVENT','DTSTART;VALUE=DATE:'+start,'DTEND;VALUE=DATE:'+end,extra,'END:VEVENT',
].join('\r\n');
const dates=readIcal(feed(event('20280228','20280301')),today);

test('snapshot includes leap day, merges adjacent nights, ignores free and cancelled entries and discards private text',()=>{
  const blocks=readIcal(feed(
    event('20280227','20280229','SUMMARY:Private\r\n secret'),
    event('20280229','20280301'),event('20280301','20280302','STATUS:CANCELLED'),
    event('20280302','20280303','TRANSP:TRANSPARENT')),today);
  assert.deepEqual(blocks,[{startDate:today,endDate:'2028-02-29'}]);
});
test('unsupported calendar data fails atomically',()=>{
  for(const bad of [event('20280230','20280302'),event('20280228','20280228'),event('20280228','20280302','RRULE:FREQ=DAILY'),
    event('20280228T090000','20280301'),'PRODID:-//OneStopShop//Inventory//EN','BEGIN:VEVENT']){
    assert.throws(()=>readIcal(feed(event('20280228','20280229'),bad),today));
  }
});
test('replacement scoped to source and unit, preserves manual rates and refuses ambiguous pooled inventory',()=>{
  const old=replaceSnapshot([],'a','Airbnb',dates,1).next;
  const all=replaceSnapshot(old,'b','Airbnb',dates,1).next;
  const other=replaceSnapshot(all,'a','Booking',dates,1).next;
  assert.deepEqual(replaceSnapshot(other,'a','Airbnb',dates,1).next,[...other.slice(1),...old]);
  assert.deepEqual(replaceSnapshot(other,'a','Airbnb',[],1).next,other.slice(1));
  assert.throws(()=>replaceSnapshot(old,'a','Airbnb',dates,2));
  assert.equal(replaceSnapshot(Array(364).fill(old[0]),'b','Booking',dates,1).next.length,365);
  assert.throws(()=>replaceSnapshot(Array(365).fill(old[0]),'b','Booking',dates,1));
});
test('calendar, exported dates and booking validation agree even after repricing',()=>{
  const blocks=replaceSnapshot([],'a','Airbnb',dates,1).next;
  const rules=[...blocks,{id:'manual',unitId:'a',nightlyRate:80,startDate:today,endDate:'2028-03-03'}];
  const locks=[new Set(['2028-03-01','2028-03-02']),new Set(['2028-03-02'])];
  assert.deepEqual(unavailableDates(locks,today,rules,'a'),[today,'2028-02-29','2028-03-02']);
  assert.deepEqual(unavailableDates(locks,today,rules,'b'),['2028-03-02']);
  assert.equal(rentalProblem(today,1,'days','a',undefined,rules),'closed');
  assert.equal(rentalProblem('2028-03-01',1,'days','a',undefined,rules),null);
});
test('export accepts 365 calendar rules and rejects the 366th',()=>{
  const price={id:'rate',nightlyRate:50,startDate:today,endDate:today};
  assert.deepEqual(unavailableDates([new Set<string>()],today,Array(365).fill(price)),[]);
  assert.throws(()=>unavailableDates([new Set<string>()],today,Array(366).fill(price)),/Invalid calendar/);
});
