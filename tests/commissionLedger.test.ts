import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import AdminPlatformGrowthPanels from '../src/components/AdminPlatformGrowthPanels';
import { CurrencyProvider } from '../src/currency';
import { calendarResponse, commissionLedger } from '../src/domain/commissionLedger';
import { financialSummary } from '../src/domain/financialSummary';
import type { Invoice } from '../src/types';

const at = (date: string) => ({ toMillis: () => Date.parse(date) });
const credit: Invoice = {
  id: 'a', status: 'paid', referenceId: 'sale-a', billingType: 'rental',
  clientName: 'Test customer', destinationId: 'bali', userId: 'buyer', payeeId: 'host',
  dateCreated: '2025-12-30', paidAtText: '2026-01-01', dueDate: '2026-01-01',
  amount: 100, partialRefundUsd: 20.25, platformCommission: 8, providerPayout: 71.75,
  partialRefundAt: at('2026-03-01T01:00:00+07:00'),
};
const full: Invoice = {
  ...credit, id: 'b', status: 'refunded', amount: 10, providerPayout: 9, platformCommission: 1,
  partialRefundUsd: undefined, partialRefundAt: undefined, refundedAtText: '2026-03-01',
};

test('refund months use UTC credit dates and include recoveries without repeating earnings', () => {
  const recovered = { ...credit, id: 'c', partialRefundUsd: 100, platformCommission: 0, providerPayout: 0 };
  const invoices = [credit, full, recovered];
  const all = commissionLedger(invoices, 'refundedAtText', '');
  assert.deepEqual(all.months, ['2026-03', '2026-02']);
  assert.equal(all.refunded, 130.25);
  assert.equal(all.refunded, financialSummary(invoices).refunded);
  const feb = commissionLedger(invoices, 'refundedAtText', '2026-02');
  assert.deepEqual(feb.rows.map(r => [r.date, r.refund]), [['2026-02-28', 20.25], ['2026-02-28', 100]]);
  assert.equal(feb.refunded, 120.25);
  assert.equal(feb.totals, null);
  assert.equal(commissionLedger(invoices, 'refundedAtText', '2026-03').refunded, 10);
  assert.equal(commissionLedger(invoices, 'refundedAtText', '2026-01').rows.length, 0);
});

test('issued invoices and net accruals retain their totals and reject invalid splits', () => {
  const invoices = [credit, full, { ...credit, id: 'bad', amount: 99 }];
  assert.deepEqual(commissionLedger(invoices, 'dateCreated', '').totals, financialSummary(invoices));
  const january = commissionLedger(invoices, 'paidAtText', '2026-01');
  assert.deepEqual(january.totals, financialSummary([credit]));
  assert.equal(january.totals?.paid, 79.75);
  assert.equal(january.invalid, 1);
  assert.equal(commissionLedger(invoices, 'paidAtText', '2026-02').totals?.paid, 0);
});

test('undated credits stay visible in all months without guessing an event month', () => {
  const invoices = [{ ...credit, partialRefundAt: undefined }, { ...full, refundedAtText: '2026-02-30' }];
  const all = commissionLedger(invoices, 'refundedAtText', '');
  assert.equal(all.undated, 2);
  assert.equal(all.refunded, 30.25);
  assert.deepEqual(all.months, []);
  assert.equal(commissionLedger(invoices, 'refundedAtText', '2026-02').rows.length, 0);
});

test('calendar deadlines use the server timestamp and exact SLA, never rounded age or booking IDs', () => {
  const createdAt = at('2026-01-01T00:00:00Z');
  const row = { id: 'expbk_00aaa001-abcd-4d3d-aaaa-bbbb00000000', createdAt, partnerConfirmationSlaHours: 4 };
  const due = createdAt.toMillis() + 4 * 3_600_000;
  assert.equal(calendarResponse(row, 1, due - 1).overdue, false);
  assert.equal(calendarResponse(row, 1, due).overdue, true);
  assert.equal(calendarResponse({ createdAt }, 5, due).overdue, false);
  assert.equal(calendarResponse({ ...row, calendarDecision: 'unavailable' }, 1, due).overdue, false);
  assert.equal(calendarResponse({ createdAt: at('invalid') }, 1, due).ageHours, null);
  assert.equal(calendarResponse({}, 1, due).ageHours, null);
});

test('commission panel hides unverified totals and actions and limits calendar reviews to the region', () => {
  const booking = {
    id: 'expbk_demo', stayTitle: 'Local tour', destinationId: 'phuket',
    calendarOwnership: 'partner_external', status: 'pending', totalAmount: 123,
    createdAt: at('2020-01-01'),
  };
  const render = (synced: boolean) => renderToStaticMarkup(
    createElement(CurrencyProvider, null, createElement(AdminPlatformGrowthPanels, {
      mode: 'commissions', activeDestinationId: 'phuket', synced, registries: { commissions: {} },
      destinations: [], propertyComplexes: [], catalogOfferings: [], serviceProviders: [],
      bookings: [booking, { ...booking, id: 'other', destinationId: 'bali', stayTitle: 'Other tour' }],
      invoices: [credit],
    })),
  );
  const pending = render(false);
  assert.match(pending, /Ждём подтверждения данных/);
  assert.doesNotMatch(pending, /Local tour|USD|Подтвердить наличие/);
  const ready = render(true);
  assert.match(ready, /Local tour/);
  assert.match(ready, /Срок ответа истёк/);
  assert.doesNotMatch(ready, /Other tour/);
  assert.match(ready, /USD 79.75/);
  assert.match(ready, /USD 20.25/);
});
