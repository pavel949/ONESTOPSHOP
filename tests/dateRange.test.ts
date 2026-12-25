import assert from 'node:assert/strict';
import test from 'node:test';
import {firstTaken,nightsBetween,opensPicker,pickDay,shiftDay} from '../src/domain/dateRange';
import {nightTaken} from '../src/domain/managedStock';

const booked=(...nights:string[])=>(night:string)=>nights.includes(night);

test('a shifted day keeps the calendar: leap years, month ends, year ends',()=>{
  assert.equal(shiftDay('2028-02-28',1),'2028-02-29');
  assert.equal(shiftDay('2027-12-31',1),'2028-01-01');
  assert.equal(shiftDay('2027-01-31',0,1),'2027-02-28');
  assert.equal(shiftDay('2027-01-15',0,-1),'2026-12-15');
  assert.equal(nightsBetween('2027-01-08','2027-01-15'),7);
});

test('the first tap starts the period, the second ends it, the third starts anew',()=>{
  const empty={from:'',until:''};
  const start=pickDay(empty,'2027-01-08',180);
  assert.deepEqual(start,{from:'2027-01-08',until:''});
  const stay=pickDay(start,'2027-01-15',180);
  assert.deepEqual(stay,{from:'2027-01-08',until:'2027-01-15'});
  assert.deepEqual(pickDay(stay,'2027-01-20',180),{from:'2027-01-20',until:''});
});

test('an earlier day or a stay over the limit starts anew',()=>{
  const start={from:'2027-01-08',until:''};
  assert.deepEqual(pickDay(start,'2027-01-05',180),{from:'2027-01-05',until:''});
  assert.deepEqual(pickDay(start,'2027-01-08',180),{from:'2027-01-08',until:''});
  assert.deepEqual(pickDay(start,'2027-02-08',30),{from:'2027-02-08',until:''});
});

test('a guest can leave on the day the next booking starts, but not stay through it',()=>{
  const taken=booked('2027-01-12','2027-01-13'),start={from:'2027-01-08',until:''};
  assert.equal(firstTaken('2027-01-08',180,taken),'2027-01-12');
  assert.deepEqual(pickDay(start,'2027-01-12',180,taken),{from:'2027-01-08',until:'2027-01-12'});
  assert.deepEqual(pickDay(start,'2027-01-14',180,taken),{from:'2027-01-14',until:''});
});

test('a taken night can not start a stay',()=>{
  const stay={from:'2027-01-08',until:'2027-01-10'};
  assert.equal(pickDay(stay,'2027-01-12',180,booked('2027-01-12')),stay);
});

test('taps and the usual keys open the calendar, digits stay typing',()=>{
  assert.equal(opensPicker({type:'click'}),true);
  for(const key of ['Enter',' ','F4'])assert.equal(opensPicker({type:'keydown',key}),true);
  assert.equal(opensPicker({type:'keydown',key:'ArrowDown',altKey:true}),true);
  for(const key of ['5','Tab','ArrowDown'])assert.equal(opensPicker({type:'keydown',key}),false);
});

test('a managed apartment is taken on nights closed by the owner or by another booking site',()=>{
  const stock={a:{blocks:[{from:'2027-01-05',until:'2027-01-07',value:1}],external:[{from:'2027-01-10',until:'2027-01-11',value:1}]}};
  assert.deepEqual(['2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-10','2027-01-11'].map(day=>nightTaken(stock,'a',day)),[false,true,true,false,true,false]);
  assert.equal(nightTaken(stock,'b','2027-01-05'),false);
});
