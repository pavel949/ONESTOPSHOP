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
