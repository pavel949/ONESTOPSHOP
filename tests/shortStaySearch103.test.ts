import { buildBookedDatesMap } from '../src/utils/pricingCalendar';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { PropertyComplex, BookingRecord } from '../src/types';
import { shortStayMatch } from '../src/domain/shortStaySearch';
import { DEFAULT_THB_PER_USD } from '../src/domain/seasonRules';

const property = {
  id: 'resort',
  destinationId: 'phuket',
  title: 'Resort',
  dealModes: ['rent_short'],
  legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
  unitSummaries: [
    {
      unitId: 'single',
      name: 'Single',
      pricePerNight: 30,
      bedrooms: 1,
      maxGuests: 1,
      availableCount: 1,
    },
    {
      unitId: 'suite',
      name: 'Suite',
      pricePerNight: 110,
      bedrooms: 2,
      maxGuests: 5,
      availableCount: 2,
      unitAmenities: ['Pool'],
    },
    {
      unitId: 'sold',
      name: 'Sold',
      pricePerNight: 10,
      bedrooms: 3,
      maxGuests: 5,
      availableCount: 0,
    },
  ],
  rateCard: {
    bahtRates: [{ nightly: 2300.25, unitId: 'suite' }],
    cleaningFee: 10,
  },
} as unknown as PropertyComplex;
function search(p = property, bookings: BookingRecord[] = []) {
  return shortStayMatch(p, '2032-04-10', '2032-04-12', 4, 2, true, bookings);
}
test('finds a qualifying category and computes actual stay total, not the cheapest ineligible room', () => {
  assert.equal(search()?.unitId, 'suite');
  // Two nights at 2,300.25 THB plus a 10 USD cleaning fee at the default rate.
  assert.equal(search()?.totalThb, 2 * 2300.25 + 10 * DEFAULT_THB_PER_USD);
  assert.equal(
    shortStayMatch(property, '2032-04-10', '2032-04-12', 6, 0, false, []),
    undefined,
  );
  assert.equal(
    shortStayMatch(property, '2032-04-10', '2032-04-12', 1, 0, false, [])
      ?.unitId,
    'single',
  );
});
test('rejects excessive stays, unverified licence, unpublished dates and custom arrival restrictions', () => {
  assert.equal(search({ ...property, legal: undefined }), undefined);
  assert.equal(
    shortStayMatch(property, '2032-04-10', '2033-04-10', 1, 0, false, []),
    undefined,
  );
  const rule = {
    id: 'window',
    unitId: 'suite',
    startDate: '2032-04-10',
    endDate: '2032-04-10',
  };
  assert.equal(
    search({
      ...property,
      rateCard: { dateOverrides: [{ ...rule, blocked: true }] },
    }),
    undefined,
  );
  assert.equal(
    search({
      ...property,
      rateCard: { bookingWindows: [{ ...rule, minNights: 3 }] },
    }),
    undefined,
  );
  assert.equal(
    search({
      ...property,
      unitSummaries: property.unitSummaries.map((x) => ({
        ...x,
        availableFrom: '2032-04-20',
      })),
    }),
    undefined,
  );
});
test('category inventory respects active and cancelled bookings and checkout boundary', () => {
  const b = {
    stayId: 'resort',
    unitId: 'suite',
    durationMonths: 1,
    durationUnit: 'days',
    checkInDate: '2032-04-10',
    status: 'active',
  } as BookingRecord;
  assert.equal(search(property, [b, b]), undefined);
  assert.ok(
    search(property, [
      b,
      { ...b, status: 'cancelled' },
      { ...b, checkInDate: '2032-04-12' },
    ]),
  );
});

test('two preparation days on each side, excluding cancelled bookings', () => {
  const stay = {
    stayId: 'resort', unitId: 'suite', durationMonths: 1, durationUnit: 'days',
    checkInDate: '2032-04-10', status: 'active',
  } as BookingRecord;
  const blocked = buildBookedDatesMap({
    propertyId: 'resort', unitId: 'suite', prepBufferDays: 2,
    bookings: [stay, { ...stay, status: 'cancelled', checkInDate: '2032-04-20' }],
  });
  assert.deepEqual([...blocked.keys()], ['08', '09', '10', '11', '12'].map(day => '2032-04-' + day));
});
