import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  stayDisplayPrice,
  recommendationShelf,
  publicReviews,
  ratingIndex,
  publishedPrice,
  mapRoute,
  validPoint,
  landmarkDetails,
} from '../src/domain/catalogPresentation';
import type {
  CatalogOffering,
  PropertyComplex,
  ProjectDistanceItem,
  ReviewRecord,
} from '../src/types';
import {
  federatedSearch,
  type SearchSources,
} from '../src/utils/federatedSearch';
import { shortStayMatch } from '../src/domain/shortStaySearch';

const item = (id: string, verticalId: string, featuredPriority: number) =>
  ({
    id,
    verticalId,
    featuredPriority,
    destinationId: 'phuket',
    priceAmount: 250,
    approvalStatus: 'approved',
    image: '/demo/1.webp',
  }) as CatalogOffering;
test('sample reviews do not inflate a listing’s public rating', () => {
  const real: Pick<ReviewRecord, 'targetType' | 'targetId' | 'rating' | 'sample'> = {
    targetType: 'property', targetId: 'stay', rating: 2,
  };
  const sample = {...real, rating: 5, sample: true};
  assert.deepEqual(publicReviews([sample, real]), [real]);
  assert.deepEqual(ratingIndex([sample, real]).get('property:stay'), {avg: 2, count: 1});
  assert.equal(ratingIndex([sample]).size, 0);
});

const rows = [
  item('a', 'guide', 3),
  item('b', 'guide', 1),
  item('c', 'food', 2),
];
test('shelf distinguishes unfiltered, returning visitor, inactive listings and empty region', () => {
  // Two per vertical keeps the rail varied; the third guide row is dropped.
  assert.deepEqual(
    recommendationShelf(rows, [], 'phuket').picks.map((x) => x.id),
    ['a', 'c', 'b'],
  );
  assert.deepEqual(
    recommendationShelf(rows, ['offer-a'], 'phuket').picks.map((x) => x.id),
    ['b', 'c'],
  );
  assert.ok(
    recommendationShelf(
      Array.from({ length: 9 }, (_, i) => item('g' + i, 'guide', 9 - i)),
      [],
      'phuket',
    ).picks.length === 2,
  );
  assert.deepEqual(recommendationShelf(rows, [], 'bali').picks, []);
  assert.equal(
    recommendationShelf(
      [{ ...rows[0], approvalStatus: 'pending' }],
      [],
      'phuket',
    ).picks.length,
    0,
  );
});
test('invalid prices cannot be presented in search or recommendations', () => {
  for (const bad of [NaN, 0, Infinity, -1, '12', null]) {
    assert.equal(publishedPrice(bad), false);
    assert.equal(
      recommendationShelf(
        [{ ...rows[0], priceAmount: bad as number }],
        [],
        'phuket',
      ).picks.length,
      0,
    );
    const src = {
      complexes: [{ title: 'Beach', area: 'Kata', minPricePerNight: bad }],
      stays: [],
      offerings: [],
      charters: [],
      investments: [],
      providers: [],
      situations: [],
    } as unknown as SearchSources;
    assert.equal(
      federatedSearch('Beach', src, { isRu: false }).totals.rentals,
      0,
    );
  }
});
test('coordinate and route fallback excludes null island and invalid links', () => {
  for (const bad of [
    { lat: 0, lng: 0 },
    { lat: 91, lng: 98 },
    { lat: NaN, lng: 98 },
    { lat: 7, lng: -181 },
    null,
    {},
  ])
    assert.equal(validPoint(bad), false);
  assert.equal(
    mapRoute({ googleMapsUri: 'https://www.google.com.example.test/maps' }),
    undefined,
  );
  assert.equal(mapRoute({ googleMapsUri: 'javascript:void(0)' }), undefined);
  assert.equal(
    mapRoute({ coordinates: { lat: 8, lng: 98 } }),
    'https://www.google.com/maps/dir/?api=1&destination=8%2C98',
  );
  assert.equal(
    mapRoute({ googleMapsUri: 'https://maps.app.goo.gl/abc' }),
    'https://maps.app.goo.gl/abc',
  );
  const d = { distanceKm: 3, walkMinutes: 12 } as ProjectDistanceItem;
  assert.equal(landmarkDetails(d, true), '3 км · 12 мин пешком');
  assert.equal(landmarkDetails(d, false), '3 km · 12 min walk');
  assert.equal(
    landmarkDetails({ ...d, distanceKm: NaN, walkMinutes: -1 }, true),
    '',
  );
});

test('map and card display selected dates at the exact seasonal THB rate', () => {
  const p = {
    id: 'x',
    destinationId: 'phuket',
    title: 'Test',
    legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-01-01' },
    minPricePerNight: 150,
    dealModes: ['rent_short'],
    rateCard: {
      dateOverrides: [
        {
          id: 'a',
          nightlyThb: 5500.25,
          startDate: '2030-04-01',
          endDate: '2030-04-02',
        },
      ],
    },
  } as unknown as PropertyComplex;
  const quote = shortStayMatch(p, '2030-04-01', '2030-04-03', 2, 0, false, [])!;
  assert.equal(stayDisplayPrice(quote, 'THB', String), '11,000.5 ฿');
  assert.equal(stayDisplayPrice(quote, 'USD', String), String(quote.totalUsd));
});
