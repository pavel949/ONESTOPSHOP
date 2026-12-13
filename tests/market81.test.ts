import assert from 'node:assert/strict';
import test from 'node:test';
import type { BookingRecord } from '../src/types';
import { customerStays } from '../src/domain/customerStay81';
const stay = {
  id: 'mine',
  destinationId: 'phuket',
  userId: 'a',
  status: 'confirmed',
  verticalKey: 'short_term_rental',
} as unknown as BookingRecord;
test('Only own relevant stays can be attached to service requests, even with a host queue', () => {
  const queue = [
    stay,
    ...[
      { userId: 'b' },
      { destinationId: 'other' },
      { verticalKey: 'car_rental' },
      { status: 'cancelled' },
      { calendarDecision: 'unavailable' },
    ].map((change) => ({ ...stay, ...change }) as BookingRecord),
  ];
  assert.deepEqual(customerStays(queue, 'a', 'phuket'), [stay]);
  assert.deepEqual(customerStays(queue, undefined, 'phuket'), []);
  assert.equal(queue.length, 6);
});
