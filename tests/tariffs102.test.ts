import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAirbnbStayQuote,
  clearCalendarRange,
  findOverrideForDate,
} from '../src/utils/pricingCalendar';
import { applies, copyRates, validThb, DEFAULT_THB_PER_USD } from '../src/domain/seasonRules';
const winter = {
  id: 'winter',
  unitId: 'suite',
  startDate: '2027-12-23',
  endDate: '2028-01-10',
  annual: true,
  nightlyThb: 5500.25,
  weeklyPct: 10,
};
const params = {
  checkInDate: '2028-12-31',
  guestsCount: 2,
  nights: 7,
  baseNightlyRate: 100,
  rateCard: { dateOverrides: [winter] },
  unitId: 'suite',
};
test('annual cross-year THB mixed with ordinary weekdays, discounted in satang', () => {
  const q = calculateAirbnbStayQuote(params);
  assert.equal(q.totalThb, 34651.57);
  assert.equal(q.nightlyBreakdown[6].priceThb, 5500.25);
  assert.equal(q.totalUsd, Math.round((q.totalThb! * 100) / 32) / 100);
  const qCustom = calculateAirbnbStayQuote({ ...params, thbPerUsd: 35 });
  assert.equal(qCustom.totalThb, 34651.57);
  assert.equal(qCustom.totalUsd, Math.round((qCustom.totalThb! * 100) / 35) / 100);
  assert.equal(
    calculateAirbnbStayQuote({ ...params, unitId: 'twin' }).totalThb,
    undefined,
  );
  assert.equal(
    calculateAirbnbStayQuote({
      ...params,
      checkInDate: '2029-01-10',
      nights: 2,
    }).totalThb,
    5500.25 + 100 * DEFAULT_THB_PER_USD,
  );
  assert.equal(applies(winter, '2027-01-01'), false);
  assert.equal(validThb(30.003), false);
});
test('one-time skip does not cancel later years, leap day is never rolled into March', () => {
  const entries = clearCalendarRange(
    [winter],
    '2028-12-31',
    '2029-01-02',
    'suite',
  );
  assert.equal(findOverrideForDate(entries, '2029-01-01', 'suite'), null);
  assert.equal(
    findOverrideForDate(entries, '2030-01-01', 'suite')?.nightlyThb,
    5500.25,
  );
  const leap = { ...winter, startDate: '2028-02-29', endDate: '2028-02-29' };
  assert.ok(applies(leap, '2032-02-29'));
  assert.ok(!applies(leap, '2031-03-01'));
});
test('preset isolates scope, removes closures and imports', () => {
  const saved = copyRates(
    [winter, { ...winter, blocked: true }, { ...winter, id: 'ical_1' }],
    undefined,
    'set',
  );
  assert.equal(saved.length, 1);
  assert.equal(saved[0].unitId, undefined);
  assert.equal(
    copyRates(saved, 'new-category', 'next')[0].unitId,
    'new-category',
  );
});
test('native baht defaults, Friday supplement and scoped percentage do not round in USD',()=>{
 const card={bahtRates:[{nightly:3100.55},{unitId:'suite',nightly:5210.35,weekend:6010.25}],dateOverrides:[{id:'adjust',startDate:'2030-01-04',endDate:'2030-01-04',adjustmentPct:10}]};
 const stay={...params,nights:2,checkInDate:'2030-01-03',rateCard:card};
 assert.equal(calculateAirbnbStayQuote(stay).totalThb,11821.63);
 assert.equal(calculateAirbnbStayQuote({...stay,unitId:'other'}).totalThb,6511.16);
});
