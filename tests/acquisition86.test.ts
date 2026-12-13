import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Journey } from '../server/journey';
import type { Results } from '../src/domain/businessResults';
import { funnel } from '../src/domain/funnel83';
import { acquisition } from '../src/domain/acquisition86';
function run(times: string[], invalid = false) {
  const items = times.map((_, i) => ({
    key: 'bookings_' + i,
    source: 'bookings',
    id: String(i),
    basis: 'none',
    revision: 1,
    client: i === 2 ? 'b' : 'a',
    touch: 'ads:' + i,
  })) as unknown as Journey[];
  const data = {
    costs: [
      {
        state: 'approved',
        source: 'general',
        refId: '',
        category: 'marketing',
        amountCents: 600,
      },
      {
        state: 'paid',
        source: 'bookings',
        refId: '1',
        category: 'marketing',
        amountCents: 200,
      },
      {
        state: 'draft',
        source: 'general',
        category: 'marketing',
        amountCents: 400,
      },
    ],
    report: {
      rows: times.map((time, i) => ({
        orderSource: 'bookings',
        orderId: String(i),
        firstReceiptAt: time,
        source: 'offline',
        state: 'sent',
        receivedUsd: 100,
        refundedUsd: 0,
        feeUsd: 10,
        dueUsd: 0,
        review: invalid && i === 0,
      })),
    },
  } as unknown as Results;
  return acquisition(funnel(items, data), data);
}
test('first receipt by time across channels, repeats, general marketing and customer contribution', () => {
  const x = run(['2026-02-01', '2026-01-01', '2026-03-01']);
  assert.deepEqual(
    [x.clients, x.repeat, x.cac, x.observedValue, x.unallocated],
    [2, 1, 400, 1500, 600],
  );
  assert.deepEqual(
    x.channels.map((c) => c.name),
    ['ads / 1', 'ads / 2'],
  );
});
test('simultaneous receipt lines are not repeat customers', () => {
  const x = run(['2026-01-01', '2026-01-01']);
  assert.equal(x.repeat, 0);
  assert.ok(
    x.channels.some(
      (c) => c.name === 'Неоднозначная метка' && c.newClients === 1,
    ),
  );
});
test('quarantined and undated documents block unit metrics', () => {
  assert.equal(run(['']).cac, null);
  assert.equal(run(['2026-01-01', '2026-03-01'], true).observedValue, null);
});
