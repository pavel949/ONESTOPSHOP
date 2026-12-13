import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { DirectOrder } from '../src/domain/direct';
import { parseCredits, reconcileCredits } from '../src/domain/bankReconciliation';
import { directCsv, directReviews, directTotals, reconciles } from '../src/domain/directReport';

const service: DirectOrder & { commissionRatePct: number } = {
  id: 'A1', buyerId: 'client', supplierId: 'owner', title: 'Synthetic', quantity: 1, notes: '',
  date: '2028-03-01', createdAt: '2028-02-28T12:00:00Z', receivedAt: '2028-02-29T21:00:00Z',
  status: 'approved', amountUsd: 100, commissionUsd: 12, commissionRatePct: 12,
  approvedAt: '2028-03-01T01:00:00+02:00', termDays: 7, dueAt: '2028-03-07T23:00:00Z',
  collectedUsd: 5.01, payments: [{ reference: 'TRX-001', amountUsd: 5.01, at: '2028-03-03T10:00:00Z' }],
};
const rental = {
  ...service, rental: true, depositUsd: 50, depositAgreedAt: service.createdAt,
  depositReceivedAt: service.receivedAt, receivedTotalUsd: 150,
  depositReturnedAt: '2028-02-29T22:00:00Z', depositReturnReference: 'RET-001',
};
const installment = service.payments[0];

test('UTC leap day, partial commission and returned deposit stay separate', () => {
  const before = structuredClone(rental);
  const feb = directTotals([rental], '2028-02', Date.parse(service.dueAt!) - 1);
  assert.deepEqual(feb, {
    volume: 10000, earned: 1200, collected: 0, returned: 0, outstanding: 699, late: 0, checking: 0,
    excluded: 0, depositHeld: 0, depositReceived: 5000, depositReturned: 5000, depositRetained: 0, depositMismatches: 0,
  });
  const march = directTotals([rental], '2028-03', Date.parse(service.dueAt!) + 1);
  assert.equal(march.collected, 501);
  assert.equal(march.earned + march.volume + march.depositReceived + march.depositReturned, 0);
  assert.equal(march.late, 699);
  assert.deepEqual(rental, before);
});

test('the reminder threshold and reported overdue balance agree at the exact due instant', () => {
  assert.equal(directTotals([service], '', Date.parse(service.dueAt!)).late, 699);
});

test('commission uses the stored rate and rent only, never rent plus deposit', () => {
  const wrong = { ...rental, commissionUsd: 18 };
  assert.equal(directTotals([wrong]).excluded, 1);
  assert.equal(directTotals([wrong]).earned, 0);
  assert.doesNotMatch(directCsv([wrong]), /"receipt"/);
});

test('server rounding to whole USD and an explicit zero commission both reconcile', () => {
  assert.equal(reconciles({ ...service, amountUsd: 104 }), true);
  const zero = { ...service, commissionRatePct: 0, commissionUsd: 0, collectedUsd: 0, payments: [] };
  assert.equal(directTotals([zero]).excluded, 0);
  assert.equal(directTotals([zero]).outstanding, 0);
});

test('stored commission rate outside the server range is excluded even if the amount balances', () => {
  const wrong = { ...service, commissionRatePct: 55, commissionUsd: 55 };
  assert.equal(reconciles(wrong), false);
});

test('a changed maturity cannot silently defer a seven-day debt for a year', () => {
  const wrong = { ...service, dueAt: '2029-03-07T23:00:00Z' };
  assert.equal(directTotals([wrong]).excluded, 1);
});

test('duplicate platform references across suppliers use the server key, irrespective of month and spaces', () => {
  const other = { ...service, id: 'B1', supplierId: 'another',
    payments: [{ ...installment, at: '2028-04-01T10:00:00Z', reference: 'trx- 001' }] };
  for (const rows of [[service, other], [other, service]]) {
    const totals = directTotals(rows, '2028-03');
    assert.equal(totals.excluded, 2);
    assert.equal(totals.collected, 0);
    assert.doesNotMatch(directCsv(rows), /"receipt"/);
  }
});

test('the same commission receipt cannot be split by whitespace within one order', () => {
  const wrong = { ...service, collectedUsd: 10.02,
    payments: [installment, { ...installment, reference: 'TR X-001' }] };
  assert.equal(reconciles(wrong), false);
});

test('an already collected reference cannot also be a pending claim on that order', () => {
  const wrong = { ...service, claim: { reference: 'trx -001', amountUsd: 5.01 } };
  assert.equal(reconciles(wrong), false);
  assert.equal(directTotals([wrong]).checking, 0);
});

test('deposit proof uniqueness matches the supplier namespace and excludes both conflicting liabilities', () => {
  const other = { ...rental, id: 'B1', depositReturnReference: 'Ret -001',
    payments: [{ ...installment, reference: 'TRX-002' }] };
  assert.equal(directTotals([rental, other]).depositMismatches, 2);
  assert.equal(directTotals([rental, other]).depositReturned, 0);
  assert.equal(directTotals([rental, { ...other, supplierId: 'another' }]).depositReturned, 10000);
});

test('rejects document identifiers the settlement server cannot issue', () => {
  for (const reference of ['X', '=FORMULA()', 'BANK\n123', 'A'.repeat(129)]) {
    assert.equal(reconciles({ ...service, payments: [{ ...installment, reference }] }), false);
    assert.equal(reconciles({ ...service, claim: { reference, amountUsd: 1 } }), false);
    assert.equal(directTotals([{ ...rental, depositReturnReference: reference }]).depositMismatches, 1);
  }
});

test('a cancelled service cannot contain a confirmed customer payment without a refund', () => {
  const wrong: DirectOrder = { ...service, status: 'cancelled', approvedAt: undefined, dueAt: undefined,
    collectedUsd: 0, payments: [] };
  assert.equal(directTotals([wrong]).excluded, 1);
});

test('refunding rent after deposit return does not return that deposit twice across UTC months', () => {
  const row: DirectOrder = { ...rental, status: 'refunded', approvedAt: undefined, dueAt: undefined,
    collectedUsd: 0, payments: [], refundedAt: '2028-03-01T00:00:00Z', refundedTotalUsd: 100 };
  assert.equal(directTotals([row], '2028-02').depositReturned, 5000);
  const march = directTotals([row], '2028-03');
  assert.equal(march.returned, 10000);
  assert.equal(march.earned + march.depositReturned, 0);
  assert.equal(directTotals([{ ...row, refundedTotalUsd: 150 }]).depositMismatches, 1);
});


const crossSupplier = {
  ...service, id: 'A2', supplierId: 'other', payments: [{ ...installment, reference: 'tr x-001' }],
};
const csv = 'reference,date,currency,amount\nTRX-001,2028-03-03,USD,5.01';

test('bank reconciliation cannot match a duplicate ledger under distinct whitespace variants', () => {
  const input = parseCredits(csv + '\nTR X-001,2028-03-03,USD,5.01');
  const result = reconcileCredits([service, crossSupplier], input);
  assert.equal(result.matchedCents, 0);
  assert.equal(result.invalidOrders, 2);
  assert.deepEqual(result.differences.map(item => item.state), ['duplicate']);
});

test('bank compares valid identifiers by the server key and retains duplicate statement evidence', () => {
  const spaced = csv.replace('TRX-', 'TR X-');
  assert.equal(reconcileCredits([service], parseCredits(spaced)).matchedCents, 501);
  const double = parseCredits(csv + '\nTR X-001,2028-03-03,USD,5.01');
  assert.equal(reconcileCredits([service], double).matchedCents, 0);
});

test('a supplier filter cannot restore duplicate revenue, debt or receipts to summary or CSV', () => {
  const all = [service, crossSupplier];
  const reviews = directReviews(all);
  for (const row of all) {
    const subset = all.filter(r => r.supplierId === row.supplierId);
    const totals = directTotals(subset, '', Date.now(), reviews);
    assert.equal(totals.excluded, 1);
    assert.equal(totals.earned + totals.volume + totals.outstanding + totals.collected, 0);
    const data = directCsv(subset, reviews);
    assert.match(data, /"review"/);
    assert.doesNotMatch(data, /"receipt"/);
  }
});

test('conflicting deposit returns also quarantine otherwise unique commission payments at the bank', () => {
  const other = { ...rental, id: 'B', payments: [{ ...installment, reference: 'TRX-002' }] };
  const result = reconcileCredits([rental, other], parseCredits(csv));
  assert.equal(result.matchedCents, 0);
  assert.equal(result.invalidOrders, 2);
});

test('an invalid short ledger reference cannot suppress a valid matching credit after space removal', () => {
  const ok = { ...service, payments: [{ ...installment, reference: 'AB C' }] };
  const bad = { ...service, id: 'broken', payments: [{ ...installment, reference: 'ABC' }] };
  const statement = parseCredits(csv.replace('TRX-001', 'AB C'));
  const report = reconcileCredits([ok, bad], statement);
  assert.equal(report.invalidOrders, 1);
  assert.equal(report.matchedCents, 501);
  assert.deepEqual(report.differences.map(d => d.state), ['invalid']);
  assert.equal(report.differences[0].ledger[0].id, 'broken');
});

test('missing and malformed ledger references remain individually traceable without echoing untrusted text', () => {
  const rows = [null, undefined, 123, ' ', '=bad()', '=bad()'].map((value, i) => ({
    ...service, id: 'invalid-' + i, payments: [{ ...installment, reference: value as string }],
  }));
  const report = reconcileCredits(rows, [], '2028-03');
  assert.equal(report.invalidOrders, rows.length);
  assert.equal(report.differences.length, rows.length);
  assert.ok(report.differences.every(d => d.state === 'invalid' && d.ledger.length === 1 && d.reference));
  assert.equal(new Set(report.differences.map(d => d.reference)).size, rows.length);
  assert.doesNotMatch(JSON.stringify(report), /bad\(\)/);
});

test('unvalidated statement references are refused before building the reconciliation index', () => {
  const [entry] = parseCredits(csv);
  for (const reference of ['', ' ', 'A', '=input', 'ABC\n123']) {
    assert.throws(() => reconcileCredits([service], [{ ...entry, reference }]), { line: 2 });
  }
});

test('non-ASCII lookalikes cannot turn into valid statement identifiers during uppercasing', () => {
  for (const ref of ['Aß01', 'TRı-001', 'ABſC']) {
    assert.throws(() => parseCredits(csv.replace('TRX-001', ref)), { line: 2 });
  }
});

test('a claim with no valid reference remains visible in all-time review even without a statement entry', () => {
  const row = { ...service, payments: [], collectedUsd: 0, claim: { reference: '', amountUsd: 1 } };
  const report = reconcileCredits([row], []);
  assert.equal(report.invalidOrders, 1);
  assert.deepEqual(report.differences.map(d => d.state), ['invalid']);
  assert.equal(report.differences[0].ledger[0].claim, true);
  assert.equal(report.matchedCents, 0);
  assert.equal(reconcileCredits([{ ...row, claim: { reference: 'VALID-1', amountUsd: 1 } }], []).differences.length, 0);
});

test('a malformed receipt cannot quarantine a different valid ASCII bank transfer', () => {
  const row = (reference: string) => ({ ...service, id: reference, payments: [{ ...installment, reference }] });
  const valid = row('ASS01');
  const malformed = row('Aß01');
  assert.equal(reconciles(malformed), false);
  const report = reconcileCredits([valid, malformed], parseCredits(csv.replace('TRX-001', 'ASS01')));
  assert.equal(report.invalidOrders, 1);
  assert.equal(report.matchedCents, 501);
});

import { bookingCommitments, needsCalendarReview } from '../src/domain/financialSummary';

test('owner dollar commitments exclude cancellations, requests, direct payments and corrupt amounts', () => {
  const active = {status:'active', totalAmount: 0.1} as const;
  assert.deepEqual(bookingCommitments([active, {status:'completed',totalAmount:0.2},
    {status:'escrow',totalAmount:100},{...active,status:'pending'},{...active,status:'cancelled'},
    {...active,directOrderId:'direct'},{...active,totalAmount:NaN},{...active,totalAmount:-5}]),
    {count:3,usd:100.3,excluded:2});
});

test('SLA count follows only external calendar requests and unresolved refusals', () => {
  const row = {calendarOwnership:'partner_external',status:'pending'} as const;
  assert.equal(needsCalendarReview(row),true);
  assert.equal(needsCalendarReview({...row,directOrderId:'direct'}),false);
  assert.equal(needsCalendarReview({...row,calendarDecision:'available'}),false);
  assert.equal(needsCalendarReview({...row,calendarDecision:'unavailable',status:'escrow'}),true);
  assert.equal(needsCalendarReview({...row,calendarDecision:'unavailable',status:'cancelled'}),false);
});

import { findDateRangeOverlap, getCanonicalDayInfo, calculateAirbnbStayQuote } from '../src/utils/pricingCalendar';

test('zero inventory stays unavailable across guest calendar, stay quote and conflict check', () => {
  const date='2029-04-02';
  const options={baseNightlyRate:120,unitInventoryCount:0};
  assert.equal(getCanonicalDayInfo(date,options).status,'blocked');
  assert.equal(getCanonicalDayInfo(date,{baseNightlyRate:120}).status,'available');
  assert.equal(findDateRangeOverlap({targetId:'property58',startDate:date,bookings:[],daysOrNights:1,unitInventoryCount:0}).hasConflict,true);
  const quote=calculateAirbnbStayQuote({...options,checkInDate:date,nights:1,guestsCount:2});
  assert.deepEqual(quote.unavailableDates,[date]);
});
