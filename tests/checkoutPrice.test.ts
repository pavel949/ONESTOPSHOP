import assert from 'node:assert/strict';
import { test } from 'node:test';
import { charterGrossUsd, listedUsd } from '../src/domain/checkoutPrice';

test('car checkout switches at seven days and rounds the total once', () => {
  const car = { pricePerDay: 100, pricePerWeek: 501 };
  assert.deepEqual([1, 6, 7, 8, 14, 60].map(days => charterGrossUsd(car, days)), [100, 600, 501, 573, 1002, 4294]);
  for (const days of [0, 1.5, 61, NaN]) assert.equal(charterGrossUsd(car, days), 0);
  assert.equal(charterGrossUsd({ ...car, pricePerWeek: 0 }, 7), 0);
});

test('missing property rates cannot produce a fabricated payable quote', () => {
  for (const value of [undefined, null, 0, -1, NaN, Infinity]) assert.equal(listedUsd(value), 0);
  assert.equal(listedUsd(1234.56), 1234.56);
});

import { servicePaymentOptions } from '../src/components/servicePaymentOptions';

test('new service checkouts enforce the configured recipient and never direct in-house funds to a supplier', () => {
  for (const mode of ['both','platform','supplier',null] as const) {
    assert.deepEqual(servicePaymentOptions(mode),{
      platform: mode === 'both' || mode === 'platform',
      supplier: mode === 'both' || mode === 'supplier',
    });
    assert.deepEqual(servicePaymentOptions(mode,true),{ platform: mode !== null, supplier: false });
  }
});

test('only the current supplier can inherit its own listing-specific recipient', async () => {
  const { readMode } = await import('../src/services/paymentPolicy');
  const listing = { id: 'test', ownerId: 'new_owner' };
  assert.equal(readMode(undefined), 'both');
  assert.equal(readMode(undefined, listing), 'inherit');
  assert.equal(readMode({ ownerId:'old_owner', recipient:'supplier' }, listing), 'inherit');
  assert.equal(readMode({ ownerId:'new_owner', recipient:'platform' }, listing), 'platform');
  assert.equal(readMode({ ownerId:'new_owner', recipient:'unknown' }, listing), null);
  assert.equal(readMode({ recipient:'inherit' }), null);
});
