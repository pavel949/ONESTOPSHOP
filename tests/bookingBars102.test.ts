import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRecord } from '../src/types';
import { weekSegments } from '../src/domain/bookingBars';
import {
  buildMonthGrid,
  buildBookedDatesMap,
} from '../src/utils/pricingCalendar';

const base = {
  id: 'a',
  stayId: 'p',
  unitId: 'u',
  durationMonths: 10,
  durationUnit: 'days',
  status: 'pending',
  checkInDate: '2026-12-29',
} as BookingRecord;
const january = buildMonthGrid(2027, 0);
const week = (offset: number) => january.slice(offset * 7, offset * 7 + 7);
const map = (bookings: BookingRecord[]) =>
  buildBookedDatesMap({
    bookings,
    propertyId: 'p',
    unitId: 'u',
    prepBufferDays: 2,
  });
test('booking continues across month and week without checkout or buffer nights', () => {
  const occupied = map([base]);
  const first = weekSegments(week(0), occupied);
  assert.equal(first.length, 1);
  assert.deepEqual(
    [first[0].first, first[0].last, first[0].fromPrevious, first[0].toNext],
    [4, 6, true, true],
  );
  const next = weekSegments(week(1), occupied);
  assert.deepEqual(
    [next[0].first, next[0].last, next[0].fromPrevious, next[0].toNext],
    [0, 3, true, false],
  );
  assert.equal(weekSegments(week(2), occupied).length, 0);
});
test('hotel lanes stack overlapping requests only within scope, then reuse freed lane', () => {
  const occupied = map([
    base,
    { ...base, id: 'b', checkInDate: '2027-01-05', status: 'active' },
    { ...base, id: 'c', checkInDate: '2027-01-08', durationMonths: 1 },
    { ...base, id: 'd', unitId: 'elsewhere' },
    { ...base, id: 'e', status: 'cancelled' },
    { ...base, id: 'f', stayId: 'other' },
  ]);
  assert.deepEqual(
    weekSegments(week(1), occupied).map((b) => [
      b.booking.id,
      b.first,
      b.last,
      b.lane,
    ]),
    [
      ['a', 0, 3, 0],
      ['b', 1, 6, 1],
      ['c', 4, 4, 0],
    ],
  );
});
test('a Sunday checkout on a monthly rental does not extend into next week', () => {
  const occupied = map([
    {
      ...base,
      durationUnit: 'months',
      durationMonths: 1,
      checkInDate: '2026-12-10',
    },
  ]);
  const [segment] = weekSegments(week(1), occupied);
  assert.equal(segment.last, 5);
  assert.equal(segment.toNext, false);
  assert.equal(weekSegments(week(2), occupied).length, 0);
});
