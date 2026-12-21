import {test} from 'node:test';
import assert from 'node:assert/strict';
import {vehiclePeriod,vehicleTiming} from '../src/domain/vehicleRental';
const today='2028-01-31';
const car={pricePerDay:40,pricePerWeek:210};
test('Vehicle return date and quote use the checkout rate for the entire period',()=>{
  assert.equal(vehiclePeriod(today,today,6,'days',car)?.gross,240);
  assert.equal(vehiclePeriod(today,today,8,'days',car)?.gross,240);
  assert.equal(vehiclePeriod(today,today,8,'days',car)?.end,'2028-02-08');
  assert.equal(vehiclePeriod(today,today,1,'months')?.end,'2028-02-29');
});
test('Invalid dates, missing weekly rates and unsafe quantities never enter availability',()=>{
  for(const n of [0,-1,61,1.5,Infinity]) assert.equal(vehiclePeriod(today,today,n,'days',car),null);
  assert.equal(vehiclePeriod(today,today,13,'months'),null);
  assert.equal(vehiclePeriod('2028-02-30',today,3,'days'),null);
  assert.equal(vehiclePeriod('2028-01-30',today,3,'days'),null);
  assert.equal(vehiclePeriod(today,today,7,'days',{...car,pricePerWeek:0}),null);
});
test('vehicle times distinguish exact rental days, late returns and incomplete pickup instructions',()=>{
  const day=vehiclePeriod(today,today,1,'days',car);
  assert.equal(vehicleTiming(day,'',''),null);
  assert.equal(vehicleTiming(day,'09:00','')?.status,'incomplete');
  assert.equal(vehicleTiming(day,'25:00','11:00')?.status,'incomplete');
  assert.equal(vehicleTiming(day,'09:00','09:01')?.status,'quote');
  assert.equal(vehicleTiming(day,'09:00','08:59')?.status,'within');
  assert.deepEqual(vehicleTiming(day,'09:00','09:00'),{
    status:'within',pickupLocal:'2028-01-31T09:00',returnLocal:'2028-02-01T09:00'
  });
  assert.equal(vehicleTiming(vehiclePeriod(today,today,1,'months'),'09:00','09:00')?.returnLocal,'2028-02-29T09:00');
})

import {validTerms,lateReturnEstimate} from '../src/domain/vehicleTerms'
test('late fee requires published supplier terms, respects grace and rounds only billable time up',()=>{
  const policy={lateHourThb:200,lateGraceMinutes:15}
  assert.equal(lateReturnEstimate({},'09:00','09:30'),null)
  assert.equal(lateReturnEstimate(policy,'09:00','09:15')?.feeThb,0)
  assert.equal(lateReturnEstimate(policy,'09:00','09:16')?.feeThb,200)
  assert.equal(lateReturnEstimate(policy,'09:00','10:15')?.feeThb,200)
  assert.equal(lateReturnEstimate(policy,'09:00','10:16')?.feeThb,400)
  assert.equal(lateReturnEstimate(policy,'09:00','08:59'),null)
  assert.equal(lateReturnEstimate(policy,'09:00','24:00'),null)
  for (const item of [{lateGraceMinutes:15},{lateHourThb:-1},{lateHourThb:NaN},{...policy,lateGraceMinutes:1440}])assert.equal(validTerms(item),false)
})

import {vehicleRequestDraft} from '../src/domain/vehicleRental';
test('late return quote keeps editable pickup and drop locations without a stale schedule or fee in the message',()=>{
  const timing=vehicleTiming(vehiclePeriod(today,today,1,'days',car),'09:00','14:15')
  assert.ok(timing?.status==='quote')
  const draft=vehicleRequestDraft(timing,' Hotel ',' Pier ',' Child seat ')
  assert.deepEqual(draft,{date:today,answers:{start:'09:00',end:'14:15',returnDate:'2028-02-01',pickup:'Hotel',drop:'Pier'},notes:'Child seat'})
  draft.answers.end='11:00'
  assert.doesNotMatch(draft.notes,/14:15|THB|2028/)
})

import {vehicleWindows,busyVehicles} from '../src/domain/vehicleRental'
test('rental search excludes a middle-day closure, includes pickup and ignores return day',()=>{
 const period=vehiclePeriod('2032-02-28','2032-02-01',3,'days')!
 const windows=vehicleWindows(['car','other','bike'].map(resource=>({resource,period})))
 assert.deepEqual(busyVehicles(windows,[
  'car__2032-02-29','other__2032-02-28','bike__2032-03-02','bike__2032-02-27','outside__2032-02-28'
 ]),new Set(['car','other']))
 const day=vehicleWindows([{resource:'car',period:vehiclePeriod('2032-02-28','2032-02-01',1,'days')!}])
 assert.equal(busyVehicles(day,['car__2032-02-29']).size,0)
})
test('overlapping aliases never shorten the check for a single vehicle',()=>{
 const day=vehiclePeriod('2032-01-31','2032-01-01',1,'days')!
 const month=vehiclePeriod('2032-01-31','2032-01-01',1,'months')!
 for(const periods of [[day,month],[month,day]]){
  const windows=vehicleWindows(periods.map(period=>({resource:'car_1',period})))
  assert.equal(windows.length,1)
  assert.ok(busyVehicles(windows,['car_1__2032-02-28']).has('car_1'))
  assert.equal(busyVehicles(windows,['car_1__2032-02-29']).size,0)
 }
})
