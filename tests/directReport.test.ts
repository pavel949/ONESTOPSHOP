import { it } from 'node:test';
import assert from 'node:assert/strict';
import { directCsv, directTotals, reconciles } from '../src/domain/directReport';
import type { DirectOrder } from '../src/domain/direct';
const row: DirectOrder = {
  id: 'direct_1',
  supplierId: 'provider',
  buyerId: 'client',
  title: 'Cleaning',
  notes: 'do not export notes',
  quantity: 1,
  amountUsd: 100,
  commissionUsd: 12,
  collectedUsd: 5,
  status: 'approved',
  date: '2026-01-31',
  createdAt: '2026-01-02T00:00:00Z',
  receivedAt: '2026-01-30T23:00:00Z',
  approvedAt: '2026-01-31T22:00:00Z',
  dueAt: '2026-02-07T22:00:00Z',
  payments: [{ amountUsd: 5, at: '2026-02-10T12:00:00Z', reference: 'P-101' }],
  claim: { amountUsd: 7, reference: 'P-102' },
};
it('reports receipts by UTC month and debt as of now, without counting the claim as money', () => {
  const now = Date.parse('2026-02-11T00:00Z');
  assert.deepEqual(directTotals([row], '2026-01', now), {
    volume: 10000,
    earned: 1200,
    collected: 0,
    returned: 0,
    outstanding: 700,
    late: 700,
    checking: 700,
    excluded: 0,
    depositHeld: 0,
    depositReceived: 0,
    depositReturned: 0,
    depositRetained: 0,
    depositMismatches: 0,
  });
  assert.deepEqual(directTotals([row], '2026-02', now), {
    volume: 0,
    earned: 0,
    collected: 500,
    returned: 0,
    outstanding: 700,
    late: 700,
    checking: 700,
    excluded: 0,
    depositHeld: 0,
    depositReceived: 0,
    depositReturned: 0,
    depositRetained: 0,
    depositMismatches: 0,
  });
  assert.equal(directTotals([row], '', Date.parse(row.dueAt!) - 1).late, 0);
});
it('does not recognize cancelled, disputed, undelivered or refunded fees', () => {
  for (const status of ['requested', 'accepted', 'received', 'completed', 'cancelled', 'refunded'] as const) {
    const r = directTotals([
      {
        ...row,
        status,
        dispute: 'test',
        payments: [],
        collectedUsd: 0,
        claim: undefined,
        refundedAt: row.receivedAt,
      },
    ]);
    assert.equal(r.earned + r.outstanding + r.collected, 0);
    assert.equal(r.returned, status === 'refunded' ? 10000 : 0);
  }
});
it('unbalanced collections are quarantined', () => {
  for (const invalid of [
    { ...row, collectedUsd: 6 },
    { ...row, commissionUsd: 3 },
    { ...row, claim: { reference: 'ref', amountUsd: 8 } },
    { ...row, payments: [...row.payments, ...row.payments], collectedUsd: 10 },
  ]) {
    assert.equal(reconciles(invalid), false);
    assert.equal(directTotals([invalid]).excluded, 1);
    assert.equal(directTotals([invalid]).collected, 0);
  }
});
it('CSV separates orders from paid installments and omits customer and notes', () => {
  const csv = directCsv([row]);
  assert.equal(csv.split('\r\n').length, 3);
  assert.match(csv, /"order".*"100.00","12.00",""/);
  assert.match(csv, /"receipt".*"5.00","P-101"/);
  assert.doesNotMatch(csv, /client|export notes|P-102/);
});

const rental: DirectOrder = {
  ...row, rental: true, status: 'received', collectedUsd: 0, claim: undefined,
  approvedAt: undefined, dueAt: undefined, payments: [],
  depositUsd: 250, depositAgreedAt: '2026-01-20T00:00:00Z',
  depositReceivedAt: row.receivedAt, receivedTotalUsd: 350,
};
const feb = '2026-02-02T00:00:00Z';
const separate = { ...rental, depositReturnedAt: feb, depositReturnReference: 'DEP-01' };

it('only received deposits become supplier liabilities, regardless of selected month or dispute', () => {
  const accepted = { ...rental, status: 'accepted' as const, receivedAt: undefined,
    receivedTotalUsd: undefined, depositReceivedAt: undefined };
  assert.equal(directTotals([accepted]).depositHeld, 0);
  assert.equal(directTotals([accepted]).excluded, 0);
  const current = directTotals([{ ...rental, dispute: 'case' }], '2026-02');
  assert.equal(current.depositHeld, 25000);
  assert.equal(current.depositReceived + current.collected + current.volume + current.earned, 0);
  assert.equal(directTotals([rental], '2026-01').depositReceived, 25000);
  assert.equal(directTotals([separate], '2026-01').depositReturned, 0);
  assert.equal(directTotals([separate], '2026-02').depositReturned, 25000);
  assert.equal(directTotals([separate], '2026-01').depositHeld, 0);
});

it('neither turnover nor accrued fee includes the deposit', () => {
  const approved = { ...separate, status: 'approved' as const, approvedAt: feb, dueAt: row.dueAt };
  const totals = directTotals([approved]);
  assert.equal(totals.volume, 10000);
  assert.equal(totals.earned, 1200);
  assert.equal(totals.outstanding, 1200);
  assert.equal(totals.depositReturned, 25000);
  assert.equal(totals.excluded, 0);
});

it('a combined refund or a refund after separate return both account for the deposit once', () => {
  for (const fields of [
    { ...rental, depositReturnedAt: feb, refundedTotalUsd: 350 },
    { ...separate, refundedTotalUsd: 350 },
    { ...separate, refundedTotalUsd: 100 },
  ]) {
    const totals = directTotals([{ ...fields, status: 'refunded', refundedAt: feb }]);
    assert.equal(totals.excluded, 0);
    assert.equal(totals.returned, 10000);
    assert.equal(totals.depositReturned, 25000);
    assert.equal(totals.depositHeld + totals.volume + totals.earned + totals.collected, 0);
  }
});

it('invalid deposit states are excluded and identified in CSV', () => {
  for (const patch of [
    { rental: false }, { depositUsd: -1 }, { depositUsd: 2.5 }, { depositAgreedAt: undefined },
    { receivedTotalUsd: 100 }, { depositReceivedAt: 'bad' }, { depositReturnedAt: feb },
    { depositReturnedAt: row.createdAt, depositReturnReference: 'DEP-01' },
    { status: 'approved', approvedAt: feb, dueAt: row.dueAt },
    { status: 'refunded', refundedAt: feb, refundedTotalUsd: 300, depositReturnedAt: feb },
    { status: 'refunded', refundedAt: feb, refundedTotalUsd: 350 },
  ] as Partial<DirectOrder>[]) {
    const invalid = { ...rental, ...patch };
    const totals = directTotals([invalid]);
    assert.equal(totals.excluded, 1);
    assert.equal(totals.depositMismatches, 1);
    assert.equal(totals.depositHeld + totals.depositReceived + totals.depositReturned + totals.earned, 0);
    assert.match(directCsv([invalid]), /"review".*,"1"$/);
  }
});

it('deposit events have separate CSV fields, never a commission receipt', () => {
  const [head, order, received, returned] = directCsv([separate]).split('\r\n').map(line=>line.split(','));
  for (const line of [order, received, returned]) assert.equal(line.length, head.length);
  assert.equal(order[head.indexOf('deposit_held_usd')], '"0.00"');
  assert.equal(received[head.indexOf('deposit_received_usd')], '"250.00"');
  assert.equal(returned[head.indexOf('deposit_returned_usd')], '"250.00"');
  assert.equal(returned[head.indexOf('reference')], '"DEP-01"');
  assert.equal(returned[head.indexOf('receipt_usd')], '""');
  assert.equal(received[head.indexOf('order_usd')], '""');
});

it('duplicate deposit return documents quarantine both rows within the same supplier only', () => {
  const duplicate = { ...separate, id: 'second', depositReturnReference: ' dep-01 ' };
  const rows = [separate, duplicate];
  const totals = directTotals(rows);
  assert.equal(totals.depositMismatches, 2);
  assert.equal(totals.excluded, 2);
  assert.equal(totals.depositReturned, 0);
  assert.doesNotMatch(directCsv(rows), /"deposit_returned"/);
  const independent = directTotals([separate, { ...duplicate, supplierId: 'other' }]);
  assert.equal(independent.depositReturned, 50000);
  assert.equal(independent.depositMismatches, 0);
});

it('rentals without a deposit do not create synthetic deposit events', () => {
  const free = { ...rental, depositUsd: 0, depositAgreedAt: undefined, depositReceivedAt: undefined, receivedTotalUsd: 100 };
  assert.equal(directTotals([free]).excluded, 0);
  assert.equal(directTotals([free]).depositReceived, 0);
  assert.doesNotMatch(directCsv([free]), /"deposit_received"/);
});

it('87 a later full refund reverses only the withheld part in the new period',()=>{
 const inspect={at:feb,signedAt:feb,km:5,fuel:90,condition:'scratch',photoHash:'synthetic'};
 const vehicle:DirectOrder={...separate,rentalKind:'vehicle',pickup:inspect,dropoff:inspect,
   deduction:{cents:505,reason:'Repair ABC-123',proposedAt:feb,acceptedAt:feb},
   retainedCents:505,status:'refunded',refundedAt:'2026-03-02T00:00:00Z',refundedTotalUsd:105.05,retainedRefundReference:'REF-02'};
 const february=directTotals([vehicle],'2026-02');
 const march=directTotals([vehicle],'2026-03');
 assert.deepEqual([february.depositReturned,february.depositRetained,february.earned],[24495,505,0]);
 assert.deepEqual([march.depositReturned,march.depositRetained,march.returned,march.earned],[505,-505,10000,0]);
 const [header,...events]=directCsv([vehicle]).split('\r\n').map(row=>row.split(','));
 assert.equal(events.find(e=>e[2]==='"retention_reversed"')?.[header.indexOf('deposit_retained_usd')],'"-5.05"');
 for(const corrupt of [{retainedCents:510},{retainedRefundReference:'DEP-01'},{deduction:undefined},{refundedTotalUsd:100}])
   assert.equal(directTotals([{...vehicle,...corrupt}]).depositMismatches,1);
});
