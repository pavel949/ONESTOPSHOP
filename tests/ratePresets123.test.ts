import test from 'node:test';
import assert from 'node:assert/strict';
import {
  type RateRows,
  applyRatePreset,
  ratePreset,
} from '../src/domain/ratePresets';
import { bookingNotice, rentalSnapshot } from '../src/domain/residenceTerms';
import {
  findOverrideForDate,
  getCanonicalDayInfo,
} from '../src/utils/pricingCalendar';
import { resolveCalendarUnits } from '../src/domain/calendarUnits';

const full = { base: true, policy: true },
  none = { base: false, policy: false };
const interval = {
  startDate: '2030-12-23',
  endDate: '2031-01-11',
  annual: true,
};
const source: RateRows = {
  rules: [
    { id: 'whole', ...interval, nightlyThb: 1000 },
    { id: 'std', unitId: 'standard', ...interval, nightlyThb: 3000 },
    {
      id: 'holiday',
      unitId: 'deluxe',
      ...interval,
      nightlyThb: 4500.75,
      weeklyPct: 5,
      monthlyPct: 10,
      exclusions: [{ start: '2031-01-02', end: '2031-01-03' }],
    },
    { id: 'ical_external', unitId: 'deluxe', ...interval, blocked: true },
  ],
  bahtRates: [
    { nightly: 1300 },
    { unitId: 'deluxe', nightly: 3220.75, weekend: 3520.25 },
    { unitId: 'standard', nightly: 2000 },
  ],
  bookingPolicies: [
    { noticeDays: 5 },
    {
      unitId: 'deluxe',
      noticeDays: 0,
      cutoff: '09:00',
      shortCancellation: 'moderate',
      longCancellation: 'strict',
      shortTerms: 'Five days',
      longTerms: 'Two weeks',
    },
  ],
};
const target: RateRows = {
  rules: [
    { id: 'prior', unitId: 'unit_0', ...interval, nightlyRate: 80 },
    {
      id: 'lock',
      startDate: '2031-01-06',
      endDate: '2031-01-06',
      blocked: true,
    },
  ],
  bahtRates: [
    { nightly: 300 },
    { unitId: 'other', nightly: 1200 },
    { unitId: 'unit_0', nightly: 500 },
  ],
  bookingPolicies: [
    { noticeDays: 3 },
    { unitId: 'unit_0', noticeDays: 7, shortCancellation: 'flexible' },
  ],
};
const preset = ratePreset(source, 'deluxe', full);
test('season and chosen settings transfer only the source row and rebind to the new category', () => {
  assert.equal(preset.rules.length, 1);
  assert.equal(preset.rules[0].exclusions, undefined);
  assert.equal(JSON.stringify(preset).includes('unitId'), false);
  const result = applyRatePreset(target, preset, 'unit_0', full, 'applied');
  assert.ok(typeof result !== 'string');
  const card = resolveCalendarUnits(
    {
      dateOverrides: result.rules,
      bahtRates: result.bahtRates,
      bookingPolicies: result.bookingPolicies,
    },
    [{ unitId: 'suite' }, { unitId: 'other' }],
  );
  assert.equal(card.bahtRates?.length, 3);
  assert.equal(
    card.bahtRates?.find((r) => r.unitId === 'other')?.nightly,
    1200,
  );
  assert.equal(
    getCanonicalDayInfo('2031-01-07', {
      baseNightlyRate: 10,
      unitId: 'suite',
      rateCard: card,
    }).priceThb,
    4500.75,
  );
  assert.equal(
    findOverrideForDate(card.dateOverrides, '2032-01-02', 'suite')?.id,
    'applied_0',
  );
  assert.equal(
    findOverrideForDate(card.dateOverrides, '2031-01-06', 'suite')?.id,
    'lock',
  );
  assert.equal(
    findOverrideForDate(card.dateOverrides, '2031-01-07', 'other'),
    null,
  );
  assert.equal(
    card.bahtRates?.find((r) => r.unitId === 'suite')?.weekend,
    3520.25,
  );
  const stay = { unitSummaries: [], rateCard: card };
  const short = rentalSnapshot(stay, '2031-01-05', 'suite', 27);
  const long = rentalSnapshot(stay, '2031-01-05', 'suite', 28);
  assert.equal(short.cancellation, 'moderate');
  assert.equal(short.cancellationDetails, 'Five days');
  assert.equal(long.cancellation, 'strict');
  assert.equal(long.cancellationDetails, 'Two weeks');
  assert.equal(
    bookingNotice(
      card,
      '2031-01-05',
      'suite',
      'phuket',
      new Date('2031-01-05T01:59Z'),
    ).closed,
    false,
  );
  assert.equal(
    bookingNotice(
      card,
      '2031-01-05',
      'suite',
      'phuket',
      new Date('2031-01-05T02:00Z'),
    ).closed,
    true,
  );
  assert.equal(
    bookingNotice(
      card,
      '2031-01-05',
      'other',
      'phuket',
      new Date('2031-01-05T01:59Z'),
    ).days,
    3,
  );
});
test('old date-only presets and unchecked options preserve target settings', () => {
  const legacy = ratePreset(source, 'deluxe', none);
  assert.deepEqual(Object.keys(legacy), ['rules']);
  for (const result of [
    applyRatePreset(target, legacy, 'unit_0', full, 'x'),
    applyRatePreset(target, preset, 'unit_0', none, 'x'),
  ]) {
    assert.ok(typeof result !== 'string');
    assert.deepEqual(result.bahtRates, target.bahtRates);
    assert.deepEqual(result.bookingPolicies, target.bookingPolicies);
  }
  assert.equal(ratePreset(source, 'standard', full).bookingPolicy, undefined);
});
test('optional base-only or policy-only edits replace only selected destination row and keep general rates scoped', () => {
  const set = ratePreset({ ...source, rules: [] }, 'deluxe', full);
  const base = applyRatePreset(
    target,
    set,
    undefined,
    { base: true, policy: false },
    'batch',
  );
  assert.ok(typeof base !== 'string');
  assert.equal(base.bahtRates.find((r) => !r.unitId)?.nightly, 3220.75);
  assert.deepEqual(base.bookingPolicies, target.bookingPolicies);
  const terms = applyRatePreset(
    target,
    set,
    undefined,
    { base: false, policy: true },
    'batch',
  );
  assert.ok(typeof terms !== 'string');
  assert.deepEqual(terms.bahtRates, target.bahtRates);
  assert.equal(
    terms.bookingPolicies.find((r) => !r.unitId)?.longTerms,
    'Two weeks',
  );
  assert.equal(
    terms.bookingPolicies.find((r) => r.unitId === 'unit_0')?.shortCancellation,
    'flexible',
  );
  assert.equal(applyRatePreset(target, set, 'a', none, 'batch'), 'invalid');
});
test('limits or invalid values do not partially transfer conditions', () => {
  assert.equal(
    applyRatePreset(
      { ...target, rules: Array(365).fill(target.rules[0]) },
      preset,
      'unit_0',
      full,
      'batch',
    ),
    'limit',
  );
  assert.equal(
    applyRatePreset(
      target,
      { ...preset, bahtRate: { nightly: 1.234 } },
      'unit_0',
      full,
      'batch',
    ),
    'invalid',
  );
  assert.equal(
    applyRatePreset(
      target,
      { ...preset, bookingPolicy: { noticeDays: 0, cutoff: '25:01' } },
      'unit_0',
      full,
      'batch',
    ),
    'invalid',
  );
  assert.equal(target.bookingPolicies[1].noticeDays, 7);
});
