import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  marketParams,
  marketPath,
  marketRoute,
  niches,
  parentHub,
  hubs,
} from '../src/domain/marketHubs';

test('all niche pages resolve in every supported region and survive reload', () => {
  assert.equal(hubs.length, 3);
  for (const dest of ['phuket', 'bali', 'chiang_mai', 'bangkok'])
    for (const n of niches) {
      const path = '/' + dest + '/' + parentHub(n[0])!.slug + '/' + n[1];
      const params = marketParams(path, '?lang=ru');
      assert.equal(params.get('dest'), dest);
      assert.equal(params.get('tab'), n[0]);
      assert.equal(params.get(n[4]), n[5]);
      assert.equal(marketPath(params), path);
    }
});
test('preserve legacy filters and project routes', () => {
  const long = marketParams('/', '?tab=stays&reMode=rent_long');
  assert.equal(marketPath(long), '/phuket/real-estate/rentals');
  assert.equal(
    marketParams(marketPath(long), long.toString()).get('reMode'),
    'rent_long',
  );
  assert.equal(marketPath(new URLSearchParams('tab=stays&project=QA')), '/');
  assert.equal(marketRoute('/phuket/services/yachts'), undefined);
  assert.equal(marketRoute('/phuket/experiences/yachts/extra'), undefined);
});
