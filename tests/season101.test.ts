import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAirbnbStayQuote,
  clearCalendarRange,
  findOverrideForDate,
} from '../src/utils/pricingCalendar';
import { resolveCalendarUnits } from '../src/domain/calendarUnits';
import { rentalSnapshot } from '../src/domain/residenceTerms';

const high = {
  id: 'h',
  startDate: '2027-01-01',
  endDate: '2027-01-31',
  nightlyRate: 100,
  seasonKey: 'high' as const,
  weeklyPct: 10,
};
const peak = {
  ...high,
  id: 'p',
  startDate: '2027-01-04',
  unitId: 'A',
  seasonKey: 'peak' as const,
  nightlyRate: 200,
  weeklyPct: 0,
  monthlyPct: 20,
};
const params = {
  baseNightlyRate: 80,
  guestsCount: 1,
  checkInDate: high.startDate,
  nights: 7,
  unitId: 'A',
  rateCard: { dateOverrides: [high, peak] },
};
test('7 nights across two seasons, isolated category discount and 28-night tier', () => {
  const quote = calculateAirbnbStayQuote(params);
  assert.deepEqual(
    quote.nightlyBreakdown.map((n) => n.priceUsd),
    [100, 100, 100, 200, 200, 200, 200],
  );
  assert.equal(quote.losDiscountUsd, 30);
  assert.equal(
    calculateAirbnbStayQuote({ ...params, unitId: 'B' }).losDiscountUsd,
    70,
  );
  assert.equal(
    calculateAirbnbStayQuote({ ...params, nights: 28 }).losDiscountUsd,
    1000,
  );
});
test('shoulder percentage uses baseline, closures retain priority', () => {
  const shoulder = {
    ...high,
    seasonKey: 'shoulder' as const,
    nightlyRate: undefined,
    adjustmentPct: -25,
  };
  const result = calculateAirbnbStayQuote({
    ...params,
    rateCard: { dateOverrides: [shoulder] },
  });
  assert.equal(result.nightlyBreakdown[0].priceUsd, 60);
  assert.equal(result.seasonSummary, 'shoulder');
  assert.equal(
    findOverrideForDate([{ ...high, blocked: true }, peak], peak.startDate, 'A')
      ?.blocked,
    true,
  );
});
test('reset only one day and leave imports and other categories intact', () => {
  const imported = { ...high, id: 'ical_123', blocked: true };
  const entries = clearCalendarRange(
    [high, peak, imported],
    peak.startDate,
    peak.startDate,
  );
  assert.equal(entries.length, 4);
  assert.equal(entries[0].endDate, '2027-01-03');
  assert.equal(entries[1].startDate, '2027-01-05');
  assert.deepEqual(entries.slice(2), [peak, imported]);
});
test('date restrictions resolve new unit IDs, inclusive end and snapshot', () => {
  const card = resolveCalendarUnits(
    {
      bookingWindows: [
        { ...high, minNights: 3, label: 'common' },
        { ...peak, unitId: 'unit_0', minNights: 8, label: 'A' },
      ],
    },
    [{ unitId: 'A' }],
  );
  const quote = calculateAirbnbStayQuote({
    ...params,
    checkInDate: peak.endDate,
    rateCard: card,
  });
  assert.ok(quote.belowMinNights);
  assert.deepEqual(
    rentalSnapshot(
      { rateCard: card, unitSummaries: [], houseRules: ['quiet'] },
      peak.endDate,
      'A',
    ).notes,
    ['common', 'A'],
  );
  assert.equal(
    calculateAirbnbStayQuote({
      ...params,
      checkInDate: '2027-02-01',
      rateCard: card,
    }).minNightsRequired,
    1,
  );
});
