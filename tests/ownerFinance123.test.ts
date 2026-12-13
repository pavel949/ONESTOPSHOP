import test from 'node:test';
import assert from 'node:assert/strict';
import {
  directReportFlags,
  type BusinessReport,
  type BusinessRow,
} from '../server/businessReport';
import {
  ownerLoadError,
  ownerState,
  paymentFlags,
  cashPeriodLabel,
  checkOwnerReport,
} from '../src/domain/ownerFinance123';
import { results, type Results } from '../src/domain/businessResults';

const asOf = '2026-12-10T04:00:00.000Z';
const row: BusinessRow = {
  source: 'offline',
  id: 'i',
  orderSource: 'bookings',
  orderId: 'b',
  state: 'queued',
  review: false,
  date: '2026-11-10',
  feeUsd: 12,
  receivedUsd: 100,
  paidOutUsd: 0,
  payableUsd: 88,
  grossUsd: 100,
  refundedUsd: 0,
  heldUsd: 0,
  dueUsd: 0,
};
const report: BusinessReport = {
  destination: 'phuket',
  asOf,
  currency: 'USD',
  reviewCount: 0,
  unassignedCount: 0,
  offline: {
    receivedUsd: 100,
    refundedUsd: 0,
    heldUsd: 0,
    feeUsd: 12,
    payableUsd: 88,
    paidOutUsd: 0,
  },
  direct: { collectedUsd: 0, dueUsd: 0, overdueUsd: 0 },
  sales: { receivedUsd: 0, reversedUsd: 0, netUsd: 0 },
  rows: [row],
  agents: { shares: [], errors: [] },
};
const data: Results = { report, contracts: [], costs: [] };

test('R27: loading, no permission, session expired, service unavailable, empty and switched regions remain distinct', () => {
  assert.equal(ownerState(undefined, 'phuket', ''), 'loading');
  assert.equal(ownerState(data, 'phuket', ''), 'ready');
  assert.equal(ownerState(data, 'bali', ''), 'loading');
  assert.throws(() => checkOwnerReport(report, 'bali'), /region/);
  assert.equal(ownerState(data, 'phuket', ownerLoadError(403)), 'error');
  assert.match(ownerLoadError(403), /Нет доступа/);
  assert.match(ownerLoadError(401), /заново/);
  assert.match(ownerLoadError(503), /подключение/);
  const empty = {
    ...data,
    report: {
      ...report,
      rows: [],
      offline: { ...report.offline, receivedUsd: 0, feeUsd: 0, payableUsd: 0 },
    },
  };
  assert.equal(ownerState(empty, 'phuket', ''), 'empty');
  assert.equal(
    ownerState(
      { ...empty, report: { ...empty.report, unassignedCount: 1 } },
      'phuket',
      '',
    ),
    'ready',
  );
});

test('R27: a direct debt only becomes overdue after its deadline in snapshot time; its ID and exact amount survive projection', () => {
  const fields = directReportFlags({
    status: 'approved',
    dueAt: '2026-12-10T10:59:59+07:00',
  });
  assert.deepEqual(fields, { dueAt: '2026-12-10T03:59:59.000Z' });
  const direct: BusinessRow = {
    ...row,
    source: 'direct',
    state: 'approved',
    orderSource: 'directOrders',
    orderId: 'i',
    receivedUsd: 2.25,
    dueUsd: 9.75,
    payableUsd: 0,
    ...fields,
  };
  const r = {
    ...report,
    rows: [row, direct],
    direct: { collectedUsd: 2.25, dueUsd: 9.75, overdueUsd: 9.75 },
  };
  assert.deepEqual(checkOwnerReport(r, 'phuket'), {
    blocked: 0,
    available: 88,
  });
  assert.equal(paymentFlags(direct, fields.dueAt!).overdue, false);
  assert.equal(paymentFlags({ ...direct, dueUsd: 0 }, asOf).overdue, false);
  const overdue = results({ ...data, report: r }, '', '').lines.filter(
    (x) => paymentFlags(x, r.asOf).overdue,
  );
  assert.deepEqual(
    overdue.map((x) => [x.source, x.id, x.dueUsd]),
    [['direct', 'i', 9.75]],
  );
  assert.throws(
    () =>
      checkOwnerReport(
        { ...r, direct: { ...r.direct, overdueUsd: 9.74 } },
        'phuket',
      ),
    /totals/,
  );
  assert.throws(
    () =>
      checkOwnerReport(
        { ...r, rows: [row, { ...direct, dueAt: undefined }] },
        'phuket',
      ),
    /deadline/,
  );
});

test('R27: dispute reasons stay private; held funds are separate from money available for payout', () => {
  const fields = directReportFlags({
    status: 'received',
    dispute: 'Private reason',
    buyerId: 'customer',
  });
  assert.deepEqual(fields, { disputed: true });
  assert.equal(
    paymentFlags({ ...row, ...fields, source: 'direct' }, asOf).dispute,
    true,
  );
  assert.equal(paymentFlags({ ...row, state: 'disputed' }, asOf).dispute, true);
  assert.deepEqual(
    checkOwnerReport(
      { ...report, rows: [{ ...row, payoutBlocked: true }] },
      'phuket',
    ),
    { blocked: 88, available: 0 },
  );
  assert.throws(
    () => checkOwnerReport({ ...report, rows: [row, row] }, 'phuket'),
    /duplicate/,
  );
  assert.throws(
    () =>
      checkOwnerReport(
        { ...report, rows: [{ ...row, payableUsd: 87.99 }] },
        'phuket',
      ),
    /totals/,
  );
});

test('R27: full refunds, partial refunds and sale reversals are identifiable without treating a supplier refund as our payout', () => {
  const refunded = {
    ...row,
    state: 'refunded',
    payableUsd: 0,
    feeUsd: 0,
    refundedUsd: 100,
  };
  const r = {
    ...report,
    rows: [refunded],
    offline: { ...report.offline, payableUsd: 0, refundedUsd: 100, feeUsd: 0 },
  };
  assert.deepEqual(checkOwnerReport(r, 'phuket'), { blocked: 0, available: 0 });
  assert.equal(results({ ...data, report: r }, '', '').income, 0);
  assert.equal(paymentFlags(refunded, asOf).refund, true);
  assert.equal(paymentFlags({ ...row, refundedUsd: 3.75 }, asOf).refund, true);
  assert.equal(
    paymentFlags({ ...row, source: 'direct', state: 'refunded' }, asOf).refund,
    true,
  );
  assert.equal(
    paymentFlags({ ...row, source: 'sale', state: 'reversed' }, asOf).refund,
    true,
  );
  assert.equal(paymentFlags({ ...refunded, review: true }, asOf).refund, false);
});

test('R27: a closed period can be previewed without claiming a new reconciliation', () => {
  const now = new Date(asOf),
    preview = { ready: false, version: 0, recorded: false };
  assert.match(cashPeriodLabel('2026-12', preview, now), /ещё не завершён/);
  assert.match(
    cashPeriodLabel('2026-11', { ...preview, ready: true }, now),
    /Можно зафиксировать/,
  );
  assert.match(
    cashPeriodLabel('2026-11', { ...preview, version: 2 }, now),
    /версия 2.*загрузите выписку/,
  );
  assert.match(
    cashPeriodLabel(
      '2026-11',
      { ...preview, ready: true, recorded: true, version: 2 },
      now,
    ),
    /Месяц сверен/,
  );
});
