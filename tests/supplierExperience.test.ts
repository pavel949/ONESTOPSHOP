import assert from 'node:assert/strict';
import { test } from 'node:test';
import { availableExperiences, buildExperience, emptyExperience } from '../src/domain/supplierExperience';

const category = { id: 'workshops', group: 'experiences' as const, isActive: true, subcategories: ['Food', 'Art'] };
const draft = {
  ...emptyExperience, title: '  Painting  ', description: '  Includes materials  ', area: ' Old town ',
  verticalId: category.id, subcategory: 'Art', pricingUnit: 'per_person' as const,
  priceAmount: 75, capacity: 8, durationLabel: '2 hours',
};
const build = (update: Partial<typeof draft> = {}) => buildExperience({ ...draft, ...update }, [category], 'phuket', false);

test('partner experience stores the chosen public filter and price unit without asserting verification', () => {
  const result = build();
  assert.deepEqual(result, { ...draft, title: 'Painting', description: 'Includes materials', area: 'Old town',
    destinationId: 'phuket', managedByInHouseTeam: false, highlights: [], customAttributes: {} });
  assert.equal(buildExperience(draft, [category], 'phuket', true)?.managedByInHouseTeam, true);
});

test('missing, inactive, service-only or changed taxonomy cannot silently redirect a new offer', () => {
  for (const rows of [[], [{ ...category, isActive: false }], [{ ...category, group: 'services' as const }],
    [{ ...category, subcategories: ['Food'] }]]) {
    assert.equal(buildExperience(draft, rows, 'phuket', false), null);
  }
  assert.equal(build({ verticalId: 'sea_programs' }), null);
  assert.equal(build({ subcategory: 'Private Yachts' }), null);
  assert.equal(availableExperiences([category, { ...category, isActive: false }]).length, 1);
  assert.equal(buildExperience(emptyExperience, [category], 'phuket', false), null);
});

test('invalid money, capacity and text are rejected instead of substituting values or truncating them', () => {
  for (const priceAmount of [NaN, -1, 0, 9, 10.5, Infinity, 1000001]) assert.equal(build({ priceAmount }), null);
  for (const capacity of [NaN, 0, 1.5, 81]) assert.equal(build({ capacity }), null);
  for (const update of [{ title: '  a ' }, { title: 't'.repeat(161) }, { area: ' ' }, { area: 'a'.repeat(81) },
    { durationLabel: ' ' }, { durationLabel: 't'.repeat(61) }, { description: ' ' }, { description: 'd'.repeat(2001) }]) {
    assert.equal(build(update), null);
  }
  assert.equal(build({ priceAmount: 10, capacity: 1 })?.priceAmount, 10);
  assert.equal(build({ priceAmount: 1000000, capacity: 80 })?.capacity, 80);
});

test('catalog author enters actual duration and capacity, retaining the full Firestore price and capacity range', () => {
  const buildCatalog = (capacity: number) => buildExperience({ ...draft, priceAmount: 1, capacity }, [category], 'phuket', false, 'catalog');
  assert.equal(buildCatalog(500)?.capacity, 500);
  assert.equal(buildCatalog(500)?.priceAmount, 1);
  assert.equal(buildCatalog(500)?.durationLabel, '2 hours');
  assert.equal(buildCatalog(501), null);
  assert.equal(buildCatalog(0), null);
  assert.deepEqual(buildCatalog(10)?.highlights, []);
});
