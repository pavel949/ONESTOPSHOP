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

test('one shared bill is counted once and never reassigned to a changed contract', () => {
  const data = {
    report: { rows: [], direct: { dueUsd: 0 }, unassignedCount: 0 },
    costs: [
      {
        id: 'cost',
        source: 'general',
        refId: '',
        state: 'paid',
        date: '2026-03-01',
        amountCents: 10001,
        allocations: [
          { contractId: 'one', revision: 1, amountCents: 6001 },
          { contractId: 'two', revision: 2, amountCents: 4000 },
        ],
      },
    ],
    contracts: [
      { id: 'one', mode: 'managed', revision: 1 },
      { id: 'two', mode: 'owned', revision: 2 },
    ].map((x) => ({
      ...x,
      start: '2026-01-01',
      end: '2026-12-31',
      assetSource: 'stays',
      assetId: x.id,
    })),
  } as unknown as Results;
  assert.equal(results(data, '', '').out, 10001);
  assert.equal(results(data, '2026-03', 'managed').out, 6001);
  assert.equal(results(data, '2026-03', 'owned').out, 4000);
  data.contracts[0].revision++;
  assert.equal(results(data, '', 'managed').out, 0);
  assert.equal(results(data, '', 'unmatched').out, 6001);
  assert.equal(results(data, '', '').out, 10001);
});
test('partner accrual hits its own month once, booking model follows the contractual row and broken evidence blocks net', () => {
  const data = {
    costs: [],
    contracts: [],
    report: {
      unassignedCount: 0,
      direct: { dueUsd: 0 },
      rows: [
        {
          orderSource: 'bookings',
          orderId: 'x',
          source: 'offline',
          state: 'sent',
          date: '2026-01-30',
          feeUsd: 12,
        },
      ],
      agents: {
        errors: [],
        shares: [
          {
            key: 'bookings_x',
            date: '2026-02-02',
            amount: 150,
            paid: '2026-03-05',
          },
        ],
      },
    },
  } as unknown as Results;
  assert.equal(results(data, '', '').afterPartners, 1050);
  assert.equal(results(data, '2026-02', 'unmatched').afterPartners, -150);
  assert.equal(results(data, '2026-03', '').afterPartners, 0);
  assert.equal(results(data, '2026-02', 'owned').afterPartners, 0);
  data.report.agents!.errors.push('x');
  assert.equal(results(data, '', '').afterPartners, null);
});

import {shopTotals,shopFor} from '../src/domain/storefrontSignals'
import {sanitizeEvent} from '../server/analytics'
test('shop sessions require a local visit, deduplicate submissions and isolate destinations',()=>{
 const row=(name:string,storefront='flowers',destination='phuket')=>({name,sessionId:'session123',props:{destination,storefront}})
 assert.deepEqual(shopTotals([row('order_submit'),row('tab_view'),row('order_submit'),row('enquiry_submit'),row('tab_view','cars','bali'),row('order_submit','cars')],'phuket'),
   [{id:'flowers',visits:1,filters:0,requests:1,orders:1,converted:1}])
 assert.equal(shopFor(new URLSearchParams('tab=services&svc=auto_rental&shop=bikes')),'bikes')
 assert.equal(shopFor(new URLSearchParams('tab=experiences&exp=hub:yachts')),'yachts')
 assert.equal(sanitizeEvent(row('tab_view','arbitrary'))?.props.storefront,undefined)
 assert.equal(sanitizeEvent(row('tab_view'))?.props.storefront,'flowers')
})
