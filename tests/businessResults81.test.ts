import test from 'node:test';
import assert from 'node:assert/strict';
import { signals } from '../server/marketSignals';
import { results, type Results } from '../src/domain/businessResults';

test('One visit per session, first source, no spillover and no order inferred from contacts', () => {
  const ev = (
    name: string,
    props: Record<string, unknown> = {},
    sessionId = 'session1',
  ) => ({ name, sessionId, props: { destination: 'phuket', ...props } });
  const snapshot = signals(
    [
      ev('tab_view', { tab: 'home', origin: 'partner' }),
      ev('tab_view', { tab: 'services' }),
      ev('search_submit', { results: 0 }),
      ev('search_submit', { results: 2 }),
      ev('contact_click'),
      ev('order_submit', { destination: 'samui' }),
      ev('tab_view', { tab: 'become-partner' }, 'session2'),
      ev('partner_submit', {}, 'session2'),
      ev('enquiry_submit'),
      ev('enquiry_submit'),
    ],
    'phuket',
  );
  assert.deepEqual(snapshot, {
    visits: 2,
    search: 1,
    zero: 1,
    contact: 1,
    enquiries: 1,
    orders: 0,
    partner: 1,
    applied: 1,
    channels: [
      { origin: 'partner', visits: 1, requests: 1 },
      { origin: 'organic', visits: 1, requests: 0 },
    ],
  });
});
test('Accrual by contract and source, including unpaid fees, costs, review and reversals', () => {
  const date = '2026-02-01';
  const row = {
    source: 'direct',
    state: 'approved',
    date,
    orderId: 'a',
    orderSource: 'directOrders',
    assetId: 'h',
    assetSource: 'stays',
    partnerId: 'p',
    grossUsd: 500,
    feeUsd: 10.05,
    receivedUsd: 1,
  };
  const cost = {
    date,
    amountCents: 302,
    refId: 'a',
    source: 'directOrders',
    state: 'approved',
  };
  const data = {
    report: {
      rows: [
        row,
        {
          ...row,
          orderSource: 'bookings',
          assetId: 'x',
          source: 'offline',
          state: 'closed',
        },
        { ...row, review: true, orderId: 'b' },
        { ...row, orderId: 'c', source: 'sale', state: 'reversed' },
      ],
      unassignedCount: 0,
      direct: { dueUsd: 9.05 },
    },
    contracts: [
      {
        assetId: 'h',
        assetSource: 'stays',
        start: date,
        end: date,
        ownerId: 'p',
        mode: 'managed',
      },
    ],
    costs: [cost, { ...cost, state: 'pending' }],
  } as unknown as Results;
  const m = results(data, '2026-02', 'managed');
  assert.deepEqual(
    [m.income, m.out, m.margin, m.excluded],
    [1005, 302, 703, 1],
  );
  assert.equal(results(data, '', 'unmatched').margin, 1005);
  assert.equal(results(data, '2026-03', '').margin, 0);
});
