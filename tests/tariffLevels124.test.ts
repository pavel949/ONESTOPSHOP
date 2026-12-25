import test from 'node:test';
import assert from 'node:assert/strict';
import { nightThb, setTariffCell, setTariffParent, tariffFor, unitScope, type TariffRow } from '../src/domain/tariffs';
import { calculateAirbnbStayQuote, findOverrideForDate, getCanonicalDayInfo } from '../src/utils/pricingCalendar';
import { arrivalTerms, bookingNotice, rentalSnapshot } from '../src/domain/residenceTerms';
import { rentalProblem } from '../src/domain/rentalGuard';
import { resolveCalendarUnits } from '../src/domain/calendarUnits';
import { removeCalendarUnit } from '../src/domain/propertyStudio';
import type { PropertyRateCard } from '../src/types';

const hotel: PropertyRateCard = {
  minNights: 1,
  bahtRates: [
    { nightly: 3000, weekend: 3600, low: 2400, peak: 6000, cleaning: 500, deposit: 5000, minNights: 2, weeklyPct: 10 },
    { unitId: 'suite', nightly: 6000, cleaning: 900, minNights: 3 },
    { unitId: 'r501', parentId: 'suite', nightly: 7500 },
    { unitId: 'r502', parentId: 'suite' },
  ],
};
const quote = (unitId: string, checkInDate: string, nights: number, guestsCount = 2) =>
  calculateAirbnbStayQuote({ checkInDate, nights, guestsCount, baseNightlyRate: 1, rateCard: hotel, unitId, thbPerUsd: 32 });

test('a price is inherited property → category → unit, and an own price rescales inherited seasons', () => {
  assert.equal(nightThb(hotel, 'standard', 'peak', false)!.price, 6000);
  assert.equal(nightThb(hotel, 'suite', 'peak', false)!.price, 12000);
  assert.equal(nightThb(hotel, 'r502', 'peak', false)!.price, 12000);
  assert.equal(nightThb(hotel, 'r501', 'peak', false)!.price, 15000);
  assert.equal(nightThb(hotel, 'r501', 'high', false)!.price, 7500);
  assert.deepEqual(tariffFor(hotel, 'r501').cleaning, 900);
  assert.deepEqual(tariffFor(hotel, 'r501').deposit, 5000);
});

test('a peak weekend is never cheaper than a peak weekday, in baht and in the older dollar card', () => {
  assert.equal(nightThb(hotel, 'standard', 'peak', true)!.price, 7200);
  const usd: PropertyRateCard = { baseNightlyRate: 200, weekendNightlyRate: 240, peakNightlyRate: 400 };
  const price = (iso: string) => getCanonicalDayInfo(iso, { baseNightlyRate: 200, rateCard: usd }).priceUsd;
  assert.equal(price('2030-01-08'), 400); // Tuesday
  assert.equal(price('2030-01-11'), 480); // Friday
  assert.equal(price('2030-06-14'), 240); // Friday without a season price
});

test('the quote uses fees, discounts and minimum stay of the closest level', () => {
  // 11–14 June 2030: Tuesday to Friday, low season, 80% of the base.
  const own = quote('r501', '2030-06-11', 3);
  assert.equal(own.totalThb, 3 * 6000 + 900);
  assert.equal(own.belowMinNights, false);
  assert.equal(quote('r502', '2030-06-11', 2).belowMinNights, true);
  assert.equal(quote('standard', '2030-06-11', 2).totalThb, 2 * 2400 + 500);
  assert.equal(quote('standard', '2030-06-11', 1).belowMinNights, true);
  assert.equal(Math.round(own.securityDeposit * 32), 5000);
  const week = quote('standard', '2030-06-10', 7);
  assert.equal(week.losDiscountPct, 10);
});

test('category date rules and closures reach its units; imported reservations of the category do not', () => {
  const rules = [
    { id: 'a', startDate: '2030-06-11', endDate: '2030-06-11', nightlyThb: 9000, unitId: 'suite' },
    { id: 'b', startDate: '2030-06-11', endDate: '2030-06-11', nightlyThb: 1000 },
    { id: 'c', startDate: '2030-06-12', endDate: '2030-06-12', blocked: true, unitId: 'suite' },
    { id: 'ical_x', startDate: '2030-06-13', endDate: '2030-06-13', blocked: true, unitId: 'suite' },
  ];
  const card = { ...hotel, dateOverrides: rules };
  assert.equal(getCanonicalDayInfo('2030-06-11', { baseNightlyRate: 1, rateCard: card, unitId: 'r501' }).priceThb, 9000);
  assert.equal(getCanonicalDayInfo('2030-06-11', { baseNightlyRate: 1, rateCard: card, unitId: 'standard' }).priceThb, 1000);
  assert.equal(findOverrideForDate(rules, '2030-06-12', unitScope(card, 'r501'))?.blocked, true);
  assert.equal(findOverrideForDate(rules, '2030-06-13', unitScope(card, 'r501')), null);
  assert.equal(findOverrideForDate(rules, '2030-06-13', unitScope(card, 'suite'))?.blocked, true);
  assert.equal(rentalProblem('2030-06-12', 1, 'days', 'r501', { availableCount: 1 }, card), 'closed');
  assert.equal(rentalProblem('2030-06-12', 1, 'days', 'standard', { availableCount: 1 }, card), null);
});

test('booking terms follow the same three levels', () => {
  const card: PropertyRateCard = {
    ...hotel, cancellationPolicy: 'flexible',
    bookingPolicies: [{ shortCancellation: 'moderate', noticeDays: 1 }, { unitId: 'suite', shortCancellation: 'strict' }, { unitId: 'r501', noticeDays: 5 }],
    bookingWindows: [{ id: 'w', startDate: '2030-12-20', endDate: '2031-01-10', unitId: 'suite', minNights: 7 }],
  };
  assert.equal(rentalSnapshot({ rateCard: card, unitSummaries: [], houseRules: [] }, '2030-06-11', 'r501').cancellation, 'strict');
  assert.equal(bookingNotice(card, '2030-06-11', 'r501').days, 5);
  assert.equal(bookingNotice(card, '2030-06-11', 'r502').days, 1);
  assert.equal(arrivalTerms(card, '2030-12-25', 'r501').minNights, 7);
  assert.equal(arrivalTerms(card, '2030-12-25', 'standard').minNights, 2);
});

test('editing keeps rows small and ids valid after saving or removing a unit', () => {
  let rows: TariffRow[] = [];
  rows = setTariffCell(rows, undefined, 'nightly', 3000);
  rows = setTariffCell(rows, 'unit_1', 'nightly', 5000);
  rows = setTariffParent(rows, 'unit_2', 'unit_1');
  assert.deepEqual(rows, [{ nightly: 3000 }, { unitId: 'unit_1', nightly: 5000 }, { unitId: 'unit_2', parentId: 'unit_1' }]);
  const saved = resolveCalendarUnits({ bahtRates: rows }, [{ unitId: 'a' }, { unitId: 'b' }, { unitId: 'c' }]).bahtRates;
  assert.deepEqual(saved?.[2], { unitId: 'c', parentId: 'b' });
  assert.deepEqual(removeCalendarUnit<TariffRow>([{}, {}, {}], 0, rows)[2], { unitId: 'unit_1', parentId: 'unit_0' });
  assert.equal(removeCalendarUnit<TariffRow>([{}, {}, {}], 1, rows).some((r) => r.parentId), false);
  assert.deepEqual(setTariffCell(rows, 'unit_1', 'nightly', undefined), [rows[0], rows[2]]);
});
