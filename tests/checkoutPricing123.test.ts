import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkoutBaht,
  checkoutTotals,
  promoCodePct,
  promoForDisplay,
  validCheckoutPromo,
} from '../src/domain/checkoutPricing';
import {
  commissionIsSufficient,
  discountWithinSession,
  splitIsConsistent,
} from '../src/domain/pricing';
import { calculateAirbnbStayQuote } from '../src/utils/pricingCalendar';
import { resolveCommission } from '../src/utils/platformRegistries';
import { splitDiscount } from '../src/domain/bundle';
import { checkoutFx } from '../server/paymentConfig';
import { stripeAmountCents } from '../server/stripe';
import { refundProof } from '../server/refundProof';
import type { PlatformPromotion } from '../src/types';

test('fractional THB quote, seasonal discount, promo, USD commission and refund proof', () => {
  const stay = calculateAirbnbStayQuote({
    checkInDate: '2028-12-31',
    guestsCount: 2,
    nights: 7,
    baseNightlyRate: 100,
    rateCard: {
      dateOverrides: [
        {
          id: 'peak',
          startDate: '2028-12-31',
          endDate: '2029-01-07',
          nightlyThb: 5500.25,
          weeklyPct: 10,
        },
      ],
    },
  });
  assert.equal(stay.totalThb, 34651.57);
  assert.equal(stay.totalUsd, 1082.86);
  const quote = checkoutTotals(stay.totalUsd, promoForDisplay('phuket12', [
    { promoCode: 'PHUKET12', isActive: true, discountPct: 12 } as PlatformPromotion,
  ]));
  assert.deepEqual(quote, { discountUsd: 129.94, netAmountUsd: 952.92 });
  assert.deepEqual(checkoutFx(quote.netAmountUsd, true), {
    thbPerUsd: 32,
    thbAmount: 30493.44,
  });
  const split = resolveCommission({
    grossAmount: quote.netAmountUsd,
    verticalKey: 'short_term_rental',
    listingOverridePct: 15,
  });
  assert.equal(split.platformCommissionAmount, 142.94);
  assert.equal(split.providerPayoutAmount, 809.98);
  assert.ok(
    splitIsConsistent({
      amount: quote.netAmountUsd,
      platformCommission: split.platformCommissionAmount,
      providerPayout: split.providerPayoutAmount,
    }),
  );
  const amount = stripeAmountCents(quote.netAmountUsd);
  assert.equal(amount, 95292);
  const proof = {
    id: 're_trial',
    currency: 'usd',
    status: 'succeeded',
    payment_intent: 'pi_trial',
    amount,
    metadata: { invoiceId: 'r09' },
  };
  assert.equal(refundProof(proof, 'pi_trial', amount, 'r09')?.confirmed, true);
  assert.equal(
    refundProof({ ...proof, amount: amount - 1 }, 'pi_trial', amount, 'r09'),
    null,
  );
  assert.equal(
    refundProof({ ...proof, currency: 'thb' }, 'pi_trial', amount, 'r09'),
    null,
  );
});

test('fractional amounts do not lose cents on percentage boundaries or at the USD 1 minimum', () => {
  assert.deepEqual(checkoutTotals(700.25, 12), {
    discountUsd: 84.03,
    netAmountUsd: 616.22,
  });
  assert.deepEqual(checkoutTotals(1.01, 40), {
    discountUsd: 0.01,
    netAmountUsd: 1,
  });
  assert.deepEqual(checkoutTotals(10.05, 10), {
    discountUsd: 1.01,
    netAmountUsd: 9.04,
  });
  assert.deepEqual(checkoutTotals(99, 5), { discountUsd: 5, netAmountUsd: 94 });
});

test('whole-dollar bundle, exact discount sum and one-line refund in cents', () => {
  const gross = 205;
  const { discountUsd, netAmountUsd } = checkoutTotals(gross, 5);
  const discounts = splitDiscount([100, 105], discountUsd);
  assert.deepEqual(discounts, [5, 5]);
  const matches = (invoiceDiscounts: number[]) =>
    discountWithinSession({
      sessionGrossUsd: gross,
      sessionNetUsd: netAmountUsd,
      invoiceDiscounts,
      invoiceCount: 2,
    });
  assert.ok(matches(discounts));
  assert.ok(!matches([5, 4.99]));
  assert.ok(!matches([5, 5.01]));
  const paid = stripeAmountCents(netAmountUsd);
  const refund = stripeAmountCents(105 - discounts[1]);
  assert.equal(paid - refund, 9500);
  assert.ok(
    refundProof(
      {
        id: 're_item',
        payment_intent: 'pi_bundle',
        currency: 'usd',
        amount: refund,
        metadata: { invoiceId: 'second' },
        status: 'succeeded',
      },
      'pi_bundle',
      refund,
      'second',
    )?.confirmed,
  );
});

test('split must be exact to cents, both components required for modern invoices', () => {
  const inv = {
    amount: 700.25,
    platformCommission: 105.04,
    providerPayout: 595.21,
  };
  assert.ok(splitIsConsistent(inv));
  assert.ok(!splitIsConsistent({ ...inv, providerPayout: 595.24 }));
  assert.ok(!splitIsConsistent({ ...inv, providerPayout: undefined }));
  assert.ok(!splitIsConsistent({ ...inv, providerPayout: 595.251 }));
  assert.ok(commissionIsSufficient({ ...inv, ratePct: 15 }));
  assert.ok(
    !commissionIsSufficient({
      ...inv,
      ratePct: 15,
      platformCommission: 104.99,
    }),
  );
});

test('only a single manual promotion and one distinct bundle marker are permitted', () => {
  for (const code of ['', 'BUNDLE5', 'PHUKET12', 'BUNDLE5+PHUKET12'])
    assert.ok(validCheckoutPromo(code));
  for (const code of [
    'BUNDLE5+BUNDLE5',
    'VIP5+VIP5',
    'VIP5+PHUKET12',
    'BUNDLE5+PHUKET12+VIP5',
    'VIP5+',
    'VIP5!',
  ])
    assert.ok(!validCheckoutPromo(code));
  const offer = {
    promoCode: 'TEST',
    isActive: true,
    startDate: '2030-01-01',
    endDate: '2030-01-05',
    discountPct: 65,
  } as PlatformPromotion;
  assert.equal(promoForDisplay('TEST', [offer], '2030-01-05'), 40);
  assert.equal(promoForDisplay('TEST', [offer], '2030-01-06'), 0);
  assert.equal(
    promoForDisplay(
      'BUNDLE5',
      [{ ...offer, promoCode: 'BUNDLE5' }],
      '2030-01-05',
    ),
    0,
  );
  // Codes exist only as Promo Manager records. The former built-in codes give nothing without one.
  for (const code of ['PHUKET12', 'YACHT10', 'BALI10', 'VIP5', 'RESIDENT8'])
    assert.equal(promoForDisplay(code, [], '2030-01-05'), 0, code);
  assert.equal(
    promoForDisplay('VIP5', [{ ...offer, promoCode: 'VIP5', discountPct: 7 }], '2030-01-05'),
    7,
  );
  assert.equal(
    promoForDisplay('VIP5', [{ ...offer, promoCode: 'VIP5' }], '2030-01-05'),
    40,
  );
  assert.equal(
    promoForDisplay('PHUKET12', [{ ...offer, promoCode: 'PHUKET12', isActive: false }], '2030-01-05'),
    0,
  );
  assert.equal(
    promoForDisplay('PHUKET12', [{ ...offer, promoCode: 'phuket12 ' }], '2030-01-07'),
    0,
  );
  assert.equal(promoCodePct([], '2030-01-05'), 0);
  assert.equal(promoCodePct([{ isActive: true, discountPct: 95 }], '2030-01-05'), 80);
  assert.equal(
    promoCodePct([{ isActive: false, discountPct: 20 }, { isActive: true, discountPct: 10 }], '2030-01-05'),
    10,
  );
});

test('THB estimates use the settlement rounding order at half satang', () => {
  assert.equal(checkoutBaht(1.15, 34.5), 39.68);
  for (const rate of [32, 34.5]) {
    for (let cents = 100; cents < 10000; cents++)
      assert.equal(
        checkoutBaht(cents / 100, rate),
        checkoutFx(cents / 100, true, rate).thbAmount,
      );
  }
});

import {CENT_PRECISION,commissionUsd,splitUsd} from '../src/domain/commissionMoney'
test('cent fees round half-up once and keep legacy direct contract arithmetic',()=>{
 assert.deepEqual(splitUsd(12.35,20),{platformCommission:2.47,providerPayout:9.88})
 assert.equal(commissionUsd(135,12.5,CENT_PRECISION),16.88)
 assert.equal(commissionUsd(135,12.5),17)
 assert.equal(commissionUsd(280,18,CENT_PRECISION),50.4)
 assert.equal(commissionUsd(280,18),50)
 for(const rate of [0,1.25,12.5,29.97,50]){
  for(const gross of [1,1.01,1.05,23.99,110.75,913.11]){
   const split=splitUsd(gross,rate)
   assert.ok(splitIsConsistent({amount:gross,...split}))
   assert.ok(commissionIsSufficient({amount:gross,...split,ratePct:rate}))
  }
 }
})
