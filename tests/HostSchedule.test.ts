import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hostBookings,hostWeek,hostEvent,visitActions,confirmedStay,unitKey} from '../src/domain/HostSchedule';
import type {PropertyComplex,BookingRecord} from '../src/types';

const property={id:'p',title:'Kata',unitSummaries:[{unitId:'a',name:'Deluxe',availableCount:2},{unitId:'b',name:'Deluxe',availableCount:1}],
  rateCard:{dateOverrides:[{id:'x',unitId:'a',startDate:'2028-02-28',endDate:'2028-02-28',blocked:true}]}} as PropertyComplex;
const base={id:'one',stayId:'p',stayOwnerId:'owner',destinationId:'phuket',checkInDate:'2028-01-31',durationUnit:'months',durationMonths:1,unitId:'a',status:'escrow',verticalKey:'long_term_rental'} as BookingRecord;
const direct={...base,id:'two',verticalKey:undefined,directOrderId:'two',status:'pending'} as BookingRecord;
test('host journal scopes by destination, host and rental, including direct stays',()=>{
  const records=[base,direct,{...direct,id:'boat',stayId:'boat'},{...base,id:'other',stayOwnerId:'someone'},{...base,id:'abroad',destinationId:'elsewhere'}];
  assert.deepEqual(hostBookings(records,[property],'phuket',false,'owner').map(b=>b.id),['one','two']);
  assert.deepEqual(hostBookings(records,[property],'phuket',true).map(b=>b.id),['one','two','other']);
  assert.equal(hostBookings(records,[property],'phuket',false).length,0);
});
test('host week isolates unit types, includes pending holds, excludes cancellations and honors leap checkout',()=>{
  const {rows}=hostWeek([property],[base,direct,{...base,id:'three',status:'cancelled'}],'2028-02-28');
  assert.deepEqual(rows[0].cells[0],{day:'2028-02-28',total:2,held:1,closed:true,conflict:true});
  assert.equal(rows[1].cells[0].total,0);
  assert.equal(rows[1].cells[0].closed,false);
  assert.equal(rows[0].cells[1].total,0);
  assert.equal(hostEvent(base,'2028-02-29','departure'),true);
  assert.equal(hostEvent(base,'2028-02-29','night'),false);
  assert.equal(hostEvent(base,'2028-01-31','arrival'),true);
});
test('missing unit linkage remains visible for review without attributing a sale to all types',()=>{
  const {rows}=hostWeek([property],[{...base,unitId:'removed'}],'2028-02-25');
  assert.equal(rows[2].capacity,null);
  assert.equal(rows[2].cells[0].conflict,true);
  assert.equal(rows[0].cells[0].total,0);
});

const nightly:BookingRecord={...base,checkInDate:'2028-03-01',durationUnit:'days',durationMonths:2,verticalKey:'short_term_rental',unitId:'b'};
test('room IDs isolate equal category names; prep buffers are not guest nights',()=>{
 const p={...property,rateCard:{prepBufferDays:1}};
 const {rows}=hostWeek([p],[nightly],'2028-02-29');
 assert.equal(unitKey(p,nightly),'b');
 assert.equal(unitKey(p,{...nightly,unitId:'unknown'}),'');
 assert.equal(rows[0].cells[0].closed,false);
 assert.equal(rows[1].cells[0].closed,true);
 assert.equal(rows[1].cells[0].total,0);
 assert.equal(rows[1].cells[1].total,1);
 assert.equal(rows[1].cells[3].prep,1);
 assert.equal(rows[1].cells[3].total,0);
 assert.equal(rows[1].cells[4].closed,false);
 assert.equal(hostEvent(nightly,'2028-03-03','departure'),true);
});
test('closed stock, unavailable bookings and check-in controls match operational dates',()=>{
 const p={...property,unitSummaries:property.unitSummaries.map(u=>({...u,availableCount:0}))};
 assert.equal(hostWeek([p],[],'2028-03-01').rows[0].cells[0].closed,true);
 const none={visit:false,complete:false};
 assert.deepEqual(visitActions(nightly,'2028-02-29'),none);
 assert.deepEqual(visitActions(nightly,'2028-03-01'),{visit:true,complete:false});
 assert.deepEqual(visitActions(nightly,'2028-03-03'),{visit:false,complete:true});
 assert.deepEqual(visitActions({...nightly,directOrderId:'d'},'2028-03-01'),none);
 const unavailable:BookingRecord={...nightly,calendarDecision:'unavailable'};
 assert.deepEqual(visitActions(unavailable,'2028-03-03'),none);
 assert.equal(confirmedStay(unavailable),false);
 assert.equal(confirmedStay(direct),false);
});

test('host calendar respects nightly THB overrides and leaves unpriced units blank',()=>{
  const p={...property,dealModes:['rent_short'],unitSummaries:property.unitSummaries.map(u=>({...u,pricePerNight:u.unitId==='a'?80:0})),
   rateCard:{dateOverrides:[{id:'test',unitId:'a',startDate:'2031-02-01',endDate:'2031-02-01',nightlyThb:3999.5}]}} as PropertyComplex
  const {rows}=hostWeek([p],[],'2031-02-01')
  assert.deepEqual(rows[0].cells[0].rate,{value:3999.5,currency:'THB'})
  assert.equal(rows[1].cells[0].rate,undefined)
})
