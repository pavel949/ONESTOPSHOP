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

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { OnboardingSignals } from '../src/components/OnboardingSignals';
import { onboardingTotals } from '../server/marketSignals';
import { track } from '../src/utils/analytics';

test('onboarding measures only subsequent submits on the same side, region, session and first choice', () => {
  const marker = (kind: string, value = 'intent', sessionId = 'session1') => ({
    sessionId, name: 'onboarding', props: {kind, value, destination: 'phuket'},
  });
  const event = (name: string, destination = 'phuket', sessionId = 'session1') => ({
    sessionId, name, props: {destination},
  });
  const report = onboardingTotals([
    event('order_submit'),
    event('partner_submit'),
    marker('services', 'auth_gate'),
    marker('not-a-choice'),
    marker('services'),
    marker('services'),
    marker('services', 'auth_gate'),
    marker('services', 'auth_gate'),
    marker('experiences'),
    marker('experiences', 'resume'),
    marker('management_company'),
    marker('management_company', 'blocked'),
    event('enquiry_submit'),
    event('order_submit'),
    marker('experiences', 'blocked'), // after first request
    event('partner_submit', 'bali'),
    event('partner_submit', 'phuket', 'other-session'),
    marker('concierge', 'intent', 'session2'),
    event('contact_click', 'phuket', 'session2'),
    marker('property_owner', 'intent', 'session3'),
    event('partner_submit', 'phuket', 'session3'),
    event('partner_submit', 'phuket', 'session3'),
    event('tab_view', 'phuket', 'session4'),
    event('search_submit', 'phuket', 'session4'),
  ], 'phuket');
  assert.deepEqual(report.demand, {started: 2, submitted: 1, authGate: 1, resumed: 1, blocked: 0});
  assert.deepEqual(report.supply, {started: 2, submitted: 1, authGate: 0, resumed: 0, blocked: 1});
  assert.deepEqual(report.choices.map(row => [row.kind, row.submitted]), [
    ['concierge', 0], ['management_company', 0], ['property_owner', 1], ['services', 1],
  ]);
  assert.doesNotMatch(JSON.stringify(report), /session1|session2/);
  const html = renderToStaticMarkup(createElement(OnboardingSignals, {data: report}));
  assert.match(html, /Управляющая компания/);
  assert.match(html, /1 \/ 2/);
  const empty = renderToStaticMarkup(createElement(OnboardingSignals, {data: onboardingTotals([], 'phuket')}));
  assert.match(empty, /не зафиксирован выбор/);
  assert.doesNotMatch(empty, /%|NaN/);
});

test('onboarding markers exclude URL, referral, free text and extra fields both in transit and at ingestion', () => {
  const sessionId = 'session123';
  const payloads: unknown[] = [];
  const props = {kind:'stays', value:'intent', destination:'phuket'};
  const extra = {query:'test@example.org', filter:'test', project:'private', channel:'private'};
  const raw = {name:'onboarding', sessionId, props};
  assert.deepEqual(sanitizeEvent({...raw, props:{...props, ...extra, origin:'partner'}}), raw);
  for (const bad of [{kind:'guest@example.org'}, {value:'private'}, {destination:'guest@example.org'},
    {destination:'p123456789'}, {destination:null}, {kind:['stays']}, {value:0}]) {
    assert.equal(sanitizeEvent({...raw, props:{...props, ...bad}}), null);
  }
  const savedFetch = globalThis.fetch;
  const location = {pathname:'/', search:'?ref=private&utm_source=google&query=secret'};
  Object.assign(globalThis, {
    window: {sessionStorage:{getItem:()=>sessionId}},
    document: {documentElement:{lang:'en'}},
    location,
    fetch: async (_url: string, init: RequestInit) => {
      payloads.push({data: JSON.parse(String(init.body)), policy:init.referrerPolicy});
    },
  });
  try {
    track('onboarding', {...props, ...extra});
    track('onboarding', {...props, kind:'private'});
    location.search = '?demo=1';
    track('onboarding', props);
    location.search = '?tab=consoles';
    track('onboarding', props);
    assert.deepEqual(payloads, [{data:raw, policy:'no-referrer'}]);
  } finally {
    globalThis.fetch = savedFetch;
    for (const key of ['window', 'document', 'location']) Reflect.deleteProperty(globalThis, key);
  }
});

test('supplier lane is validated against the partner path and kept distinct from demand and other supplier lanes', () => {
  const choice = (channel: string, sessionId = 'session1', kind = 'property_owner') => ({
    name:'onboarding', sessionId, props:{destination:'phuket', kind, value:'intent', channel},
  });
  assert.equal(sanitizeEvent(choice('developer'))?.props.channel, 'developer');
  assert.equal(sanitizeEvent(choice('restaurants'))?.props.channel, undefined);
  assert.equal(sanitizeEvent(choice('private text'))?.props.channel, undefined);
  assert.equal(sanitizeEvent(choice('stays','session1','stays'))?.props.channel, undefined);
  const result = onboardingTotals([
    choice('sales'), choice('developer'), choice('developer', 'session2'), choice('stays','session1','stays'),
    {name:'partner_submit', sessionId:'session1', props:{destination:'phuket'}},
  ], 'phuket');
  assert.equal(result.supply.started, 2);
  assert.equal(result.demand.started, 1);
  assert.equal(result.choices.find(row => row.channel === 'sales')?.submitted, 1);
  assert.equal(result.choices.find(row => row.channel === 'developer')?.submitted, 0);
  assert.equal(result.demand.submitted, 0);
});
