import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingSteps } from '../src/domain/listingSteps87';
import {
  emptyExperience,
  buildExperience,
} from '../src/domain/supplierExperience';
import { readFileSync } from 'node:fs';
test('supplier progress links exist, missing short names and whitespace, no mandatory photo', () => {
  const component = readFileSync('src/components/Consoles.tsx', 'utf8');
  const service = listingSteps(
    { name: ' X ', description: ' ', priceAmount: 10 },
    false,
  );
  assert.deepEqual(
    service.filter((x) => !x.done).map((x) => x.id),
    ['service-name', 'service-category', 'service-description'],
  );
  for (const field of [...service, ...listingSteps(emptyExperience, false)])
    assert.ok(component.includes('id="' + field.id + '"'));
  assert.equal(
    listingSteps(emptyExperience, false).find((x) => x.id === 'quick-sub')
      ?.target,
    'quick-direction',
  );
});
test('restaurant agreement with validator and pricing lock, capacity and stale category errors', () => {
  const draft = {
    ...emptyExperience,
    title: 'Thai food',
    verticalId: 'restaurants',
    subcategory: 'Thai',
    description: 'Lunch',
    durationLabel: '1h',
    area: 'Patong',
    capacity: 3,
    priceAmount: 12,
    pricingUnit: 'per_person' as const,
  };
  const category = {
    id: 'restaurants',
    isActive: true,
    group: 'experiences' as const,
    subcategories: ['Thai'],
  };
  assert.ok(buildExperience(draft, [category], 'phuket', false));
  assert.ok(listingSteps(draft, true, ['Thai']).every((x) => x.done));
  const invalid = { ...draft, capacity: 81, pricingUnit: 'per_hour' as const };
  assert.equal(buildExperience(invalid, [category], 'phuket', false), null);
  assert.deepEqual(
    listingSteps(invalid, true, ['Thai'])
      .filter((s) => !s.done)
      .map((s) => s.target),
    ['quick-direction', 'quick-capacity'],
  );
  assert.ok(listingSteps(draft, false).some((s) => !s.done));
});
