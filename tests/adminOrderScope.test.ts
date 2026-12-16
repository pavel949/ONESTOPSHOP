import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adminOrderScope } from '../src/domain/adminOrderScope';
import type { BookingRecord } from '../src/types';

const cruise = {id:'cruise',destinationId:'phuket',calendarOwnership:'partner_external',status:'pending'} as BookingRecord;
const rows: BookingRecord[] = [
  cruise, {...cruise, id:'elsewhere',destinationId:'other'}, {...cruise,id:'paid',status:'completed'},
  {...cruise,id:'external-order',directOrderId:'ext'}, {...cruise,id:'cancelled',status:'cancelled'},
  {...cruise,id:'conflict',calendarDecision:'unavailable',status:'active'}
];
test('CRM and the review queue include local non-stay orders, without counting closed and direct orders',()=>{
  const {regionalBookings,pendingBookingsCount}=adminOrderScope(rows,'phuket',true);
  assert.deepEqual(regionalBookings.map(b=>b.id),['cruise','paid','external-order','cancelled','conflict']);
  assert.equal(pendingBookingsCount,2);
  assert.equal(adminOrderScope(rows,'other',true).pendingBookingsCount,1);
});
test('missing synchronisation is distinct from a verified empty queue',()=>{
  assert.equal(adminOrderScope(rows,'phuket',false).pendingBookingsCount,undefined);
  assert.equal(adminOrderScope(rows,'empty',true).pendingBookingsCount,0);
});
