import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingNotice, rentalSnapshot } from '../src/domain/residenceTerms';
import { resolveCalendarUnits } from '../src/domain/calendarUnits';
import { removeCalendarUnit } from '../src/domain/propertyStudio';
import type { PropertyRateCard } from '../src/types';

const date = '2030-01-01';
const card: PropertyRateCard = {
  cancellationPolicy: 'flexible',
  advanceNoticeDays: 3,
  bookingPolicies: [
    {
      shortCancellation: 'moderate',
      shortTerms: '2 days',
      longCancellation: 'strict',
      longTerms: '14 days',
    },
    {
      unitId: 'suite',
      noticeDays: 0,
      cutoff: '09:00',
      shortCancellation: 'non_refundable',
    },
  ],
};
const snapshot = (nights: number, unitId: string) =>
  rentalSnapshot({ rateCard: card, unitSummaries: [] }, date, unitId, nights);
test('27 nights and 28 nights have separate terms, scope overrides do not retain stale text', () => {
  assert.equal(snapshot(27, 'room').cancellation, 'moderate');
  assert.equal(snapshot(27, 'suite').cancellation, 'non_refundable');
  assert.equal(snapshot(27, 'suite').cancellationDetails, '');
  assert.equal(snapshot(28, 'suite').cancellation, 'strict');
  assert.equal(snapshot(28, 'suite').cancellationDetails, '14 days');
  assert.equal(Object.keys(snapshot(28, 'suite')).length <= 10, true);
  assert.equal(
    rentalSnapshot(
      { unitSummaries: [], rateCard: { cancellationPolicy: 'moderate' } },
      date,
      'a',
      40,
    ).cancellation,
    'moderate',
  );
});
test('same-day cutoff is exclusive and uses destination time', () => {
  const before = new Date('2030-01-01T01:59:59Z');
  assert.equal(
    bookingNotice(card, date, 'suite', 'phuket', before).closed,
    false,
  );
  assert.equal(bookingNotice(card, date, 'suite', 'bali', before).closed, true);
  assert.equal(
    bookingNotice(card, date, 'suite', 'phuket', new Date('2030-01-01T02:00Z'))
      .closed,
    true,
  );
  assert.equal(
    bookingNotice(card, date, 'suite', 'phuket', new Date('2029-12-31T15:00Z'))
      .closed,
    false,
  );
  assert.equal(
    bookingNotice(card, date, 'room', 'phuket', before).closed,
    true,
  );
  assert.equal(
    bookingNotice(card, '2030-01-04', 'room', 'phuket', before).closed,
    false,
  );
  assert.equal(
    bookingNotice(
      card,
      '2030-01-04',
      'room',
      'phuket',
      new Date('2030-01-01T17:00Z'),
    ).closed,
    true,
  );
});
test('unit inheritance and re-indexing are stable after deleting a draft category', () => {
  const rows = removeCalendarUnit([{}, {}], 0, [
    { unitId: 'unit_1', noticeDays: 2 },
    { unitId: 'unit_0', noticeDays: 0 },
  ]);
  assert.deepEqual(
    resolveCalendarUnits({ bookingPolicies: rows }, [{ unitId: 'room' }])
      .bookingPolicies,
    [{ unitId: 'room', noticeDays: 2 }],
  );
  assert.throws(() => resolveCalendarUnits({ bookingPolicies: rows }, []));
});
