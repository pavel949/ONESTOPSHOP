/**
 * R19. Exercises real pricing, snapshot, notice and refund-evidence functions.
 * Cancellation terms are free text. An operator decides whether to refund.
 * The provider response below is synthetic and tests amount matching only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PropertyRateCard } from '../src/types';
import { bookingNotice, rentalSnapshot } from '../src/domain/residenceTerms';
import { stayRange } from '../src/domain/realEstate';
import { rentalVertical } from '../src/domain/pricing';
import { calculateAirbnbStayQuote } from '../src/utils/pricingCalendar';
import { stripeAmountCents } from '../server/stripe';
import { refundProof } from '../server/refundProof';

const arrival = '2031-02-01';
const unitId = 'poolside';
function tariff(): PropertyRateCard {
  return {
    advanceNoticeDays: 1,
    bahtRates: [{ unitId, nightly: 5500.25 }],
    bookingPolicies: [
      {
        shortCancellation: 'flexible',
        shortTerms: '24 hours',
        longCancellation: 'strict',
        longTerms: '14 days',
      },
      {
        unitId,
        shortCancellation: 'moderate',
        shortTerms: '5 days',
        noticeDays: 0,
        cutoff: '09:00',
      },
    ],
  };
}

for (const [nights, policy, terms, vertical] of [
  [27, 'moderate', '5 days', 'short_term_rental'],
  [28, 'strict', '14 days', 'long_term_rental'],
] as const) {
  test(
    'R19: ' +
      nights +
      ' nights retain accepted terms when a host changes the tariff',
    () => {
      const rateCard = tariff();
      const offer = { unitSummaries: [], rateCard };
      const period = stayRange(arrival, nights, 'days')!;
      assert.equal(period.end, nights === 27 ? '2031-02-28' : '2031-03-01');
      assert.equal(rentalVertical('days', period.days), vertical);
      const accepted = rentalSnapshot(offer, arrival, unitId, period.days);
      assert.equal(accepted.cancellation, policy);
      assert.equal(accepted.cancellationDetails, terms);
      assert.equal(accepted.notice.cutoff, '09:00');

      const override = rateCard.bookingPolicies![1];
      override.shortCancellation = 'non_refundable';
      override.longCancellation = 'non_refundable';
      override.longTerms = override.shortTerms = 'No refund';
      override.cutoff = '07:30';
      const subsequent = rentalSnapshot(offer, arrival, unitId, period.days);
      assert.equal(subsequent.cancellation, 'non_refundable');
      assert.equal(subsequent.cancellationDetails, 'No refund');
      assert.equal(subsequent.notice.cutoff, '07:30');
      assert.equal(accepted.cancellation, policy);
      assert.equal(accepted.cancellationDetails, terms);
      assert.equal(accepted.notice.cutoff, '09:00');
    },
  );
}

test('R19: 28-day February monthly lease and 28 nightly stays select the same long policy', () => {
  const rental = { unitSummaries: [], rateCard: tariff() };
  for (const start of ['2031-02-01', '2032-02-01']) {
    const lease = stayRange(start, 1, 'months')!;
    assert.equal(lease.days, start.startsWith('2031') ? 28 : 29);
    assert.equal(
      rentalSnapshot(rental, start, unitId, lease.days).cancellation,
      'strict',
    );
  }
  assert.equal(stayRange('2031-02-29', 1, 'months'), null);
});

test('R19: local Phuket midnight closes yesterday and resets advance notice before UTC midnight', () => {
  const card = tariff();
  const before = new Date('2031-01-31T16:59:59.999Z');
  const midnight = new Date('2031-01-31T17:00:00.000Z');
  const closed = (date: string, unit: string, now: Date) =>
    bookingNotice(card, date, unit, 'phuket', now).closed;
  assert.equal(closed(arrival, 'standard', before), false);
  assert.equal(closed(arrival, 'standard', midnight), true);
  assert.equal(closed(arrival, unitId, midnight), false);
  assert.equal(closed('2031-01-31', unitId, midnight), true);
  assert.equal(closed('2031-02-02', 'standard', midnight), false);
  assert.equal(
    bookingNotice(card, arrival, 'standard', 'bali', before).closed,
    true,
  );
});

test('R19: cutoff is exclusive and applies only on the local arrival day', () => {
  const card = tariff();
  const open = (iso: string) =>
    !bookingNotice(card, arrival, unitId, 'phuket', new Date(iso)).closed;
  assert.equal(open('2031-01-31T16:00Z'), true);
  assert.equal(open('2031-02-01T01:59:59.999Z'), true);
  assert.equal(open('2031-02-01T02:00Z'), false);
  assert.equal(open('2031-02-01T02:00:00.001Z'), false);
  card.bookingPolicies![1].cutoff = '00:00';
  assert.equal(open('2031-01-31T16:59:59.999Z'), true);
  assert.equal(open('2031-01-31T17:00Z'), false);
  card.bookingPolicies![1].cutoff = '24:00';
  assert.equal(open('2031-01-31T17:00Z'), false);
});

test('R19: after a policy and rate change, evidence for a manually approved full refund must match the original invoice', () => {
  const rateCard = tariff();
  const quote = () =>
    calculateAirbnbStayQuote({
      rateCard,
      unitId,
      checkInDate: arrival,
      destinationId: 'phuket',
      guestsCount: 1,
      nights: 28,
      baseNightlyRate: 100,
    });
  const original = quote();
  const accepted = rentalSnapshot(
    { unitSummaries: [], rateCard },
    arrival,
    unitId,
    28,
  );
  assert.equal(original.totalThb, 154007);
  const paid = stripeAmountCents(original.totalUsd);
  assert.equal(paid, 446397);
  rateCard.bahtRates![0].nightly = 6000;
  rateCard.bookingPolicies![0].longCancellation = 'non_refundable';
  rateCard.bookingPolicies![0].longTerms = 'No refund';
  assert.equal(accepted.cancellation, 'strict');
  assert.equal(accepted.cancellationDetails, '14 days');
  const changed = stripeAmountCents(quote().totalUsd);
  assert.notEqual(changed, paid);
  const evidence = {
    id: 're_terms125',
    payment_intent: 'pi_terms125',
    metadata: { invoiceId: 'invoice125' },
    currency: 'usd',
    status: 'succeeded',
    amount: paid,
  };
  const verify = (patch: Partial<typeof evidence>) =>
    refundProof({ ...evidence, ...patch }, 'pi_terms125', paid, 'invoice125');
  assert.equal(verify({})?.confirmed, true);
  assert.equal(verify({ amount: changed }), null);
  assert.equal(verify({ amount: paid - 1 }), null);
  assert.equal(verify({ status: 'pending' })?.confirmed, false);
  assert.equal(verify({ metadata: { invoiceId: 'other' } }), null);
});

import { savedCancellation } from '../src/domain/savedCancellation';
test('operator sees the accepted cancellation terms, with no inferred refund entitlement', () => {
  const accepted = rentalSnapshot({rateCard:tariff(),unitSummaries:[]}, arrival, unitId, 27);
  assert.match(savedCancellation(accepted, true), /Умеренная · 5 days/);
  assert.match(savedCancellation(accepted, false), /Moderate · 5 days/);
  assert.equal(savedCancellation(undefined, true), '');
  assert.match(savedCancellation({...accepted, cancellation:'unspecified'}, true), /Уточните по договору/);
});
