import test from 'node:test';
import assert from 'node:assert/strict';
import { occupancyReport, occupancyTotal } from '../src/domain/occupancy';
import { cancellationText } from '../src/domain/cancellationTerms';
import { paymentCode, readBankAccount, transferAmount } from '../src/domain/bankAccount';
import { hasAmenities, readAmenities } from '../src/domain/stayAmenities';
import type { BookingRecord, PropertyComplex } from '../src/types';

const hotel = {
  id: 'h', title: 'Hotel', destinationId: 'phuket', dealModes: ['rent_short'],
  unitSummaries: [
    { unitId: 'std', name: 'Standard', availableCount: 2 },
    { unitId: 'suite', name: 'Suite', availableCount: 1 },
    { unitId: 'r501', name: 'Suite 501', availableCount: 1 },
  ],
  rateCard: {
    bahtRates: [{ unitId: 'r501', parentId: 'suite' }],
    dateOverrides: [
      { id: 'repair', unitId: 'r501', startDate: '2030-06-01', endDate: '2030-06-10', blocked: true },
      { id: 'ical_1', unitId: 'suite', startDate: '2030-06-01', endDate: '2030-06-03', blocked: true },
    ],
  },
} as unknown as PropertyComplex;
const stay = (id: string, unitId: string | undefined, checkInDate: string, nights: number, totalAmount: number, more: Partial<BookingRecord> = {}) =>
  ({ id, stayId: 'h', unitId, checkInDate, durationMonths: nights, durationUnit: 'days', totalAmount, status: 'active', ...more }) as BookingRecord;

test('occupancy splits a stay at the month end and rolls rooms up into category and hotel', () => {
  const rows = occupancyReport([hotel], [
    stay('a', 'r501', '2030-06-29', 4, 400), // two nights in June
    stay('b', 'std', '2030-06-05', 5, 250),
    stay('c', 'std', '2030-06-05', 5, 250, { status: 'pending' }),
    stay('d', 'std', '2030-06-05', 5, 250, { status: 'cancelled' }),
  ], '2030-06');
  const by = Object.fromEntries(rows.map((r) => [r.unitId ?? 'hotel', r]));
  assert.deepEqual(rows.map((r) => r.level), [0, 1, 1, 2]);
  assert.deepEqual([by.r501.available, by.r501.sold, by.r501.revenueUsd, by.r501.adrUsd], [20, 2, 200, 100]);
  // The imported closure is occupancy, not a sale. The repair is not available at all.
  assert.deepEqual([by.suite.available, by.suite.sold, by.suite.other], [50, 2, 3]);
  assert.deepEqual([by.hotel.available, by.hotel.sold, by.hotel.revenueUsd], [110, 7, 450]);
  assert.equal(by.hotel.occupancy, 10 / 110);
  assert.equal(occupancyTotal(rows).revenueUsd, 450);
  assert.equal(occupancyReport([hotel], [stay('a', 'r501', '2030-06-29', 4, 400)], '2030-07')[0].sold, 2);
});

test('a booking without a known unit counts for the property and is reported', () => {
  const [top] = occupancyReport([hotel], [stay('x', undefined, '2030-06-12', 2, 100)], '2030-06');
  assert.deepEqual([top.sold, top.unassigned], [2, 1]);
  assert.deepEqual(occupancyReport([hotel], [], 'bad'), []);
});

test('half-filled bank details never reach a guest, and the sum follows the account currency', () => {
  const full = { bankName: 'Demo Bank', accountName: 'Demo Co', accountNumber: '000-0-00000-0' };
  assert.equal(readBankAccount({ ...full, accountNumber: '' }), null);
  assert.equal(readBankAccount({ ...full, swiftCode: 'BAD' }), null);
  assert.equal(readBankAccount(full)!.currency, 'THB');
  assert.deepEqual(transferAmount(readBankAccount(full), 100, 3250), { value: 3250, currency: 'THB' });
  assert.deepEqual(transferAmount(readBankAccount({ ...full, currency: 'USD' }), 100, 3250), { value: 100, currency: 'USD' });
});

test('amenities are recognised in studio tags and unknown link values are dropped', () => {
  assert.ok(hasAmenities(['Lagoon Swimming Pool', 'Fitness Center & Gym', 'Washer / Dryer'], ['pool', 'gym', 'washer']));
  assert.ok(!hasAmenities(['Child Pool Fence'], ['pool']));
  assert.deepEqual(readAmenities('pool,gym,evil,pool'), ['pool', 'gym']);
});

test('the guest reads a cancellation date, not the name of a policy', () => {
  const en = (_ru: string, text: string) => text, day = (iso: string) => iso;
  assert.equal(cancellationText('moderate', '2030-05-10', '2030-01-01', en, day), 'Free until 2030-05-05');
  assert.equal(cancellationText('flexible', '2030-05-10', '2030-05-09', en, day), 'Free until 2030-05-09');
  assert.match(cancellationText('strict', '2030-05-10', '2030-05-01', en, day), /has passed/);
  assert.match(cancellationText('unspecified', '2030-05-10', '2030-05-01', en, day), /Confirm/);
});

test('a transfer asks for whole baht and a code that fits a bank note', () => {
  assert.equal(transferAmount({ currency: 'THB' }, 393.63, 12596.16).value, 12596);
  assert.equal(paymentCode('chk_1798164844192_77ee503e'), '77EE503E');
  assert.equal(paymentCode('chk_legacy'), 'chk_legacy');
});
