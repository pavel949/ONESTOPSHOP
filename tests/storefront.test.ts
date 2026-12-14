import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, recommendations } from '../src/domain/storefront';
test('editor settings preserve bilingual fallback, valid filters and block order', () => {
  const s = normalize('stays', {
    title: { ru: ' Тест ', en: '' },
    enabled: ['pool', 'price'],
    order: ['tips', 'catalog', 'extras'],
  });
  assert.equal(s.title.ru, 'Тест');
  assert.equal(s.title.en, 'Before booking a stay');
  assert.deepEqual(s.enabled, ['pool']);
  assert.equal(s.order[0], 'tips');
  assert.equal(
    normalize('stays', { order: ['tips', 'tips', 'extras'] }).order[0],
    'catalog',
  );
});
test('commercial recommendations respect priority, context and emergency safeguards', () => {
  const s = normalize('services', {
    targets: ['bad', 'flowers', 'flowers', 'tours', 'restaurants'],
    source: 'flowers',
    limit: 1,
  });
  assert.deepEqual(recommendations(s, 'flowers'), ['tours']);
  assert.deepEqual(recommendations(s, 'legal'), []);
  assert.deepEqual(
    normalize('situations', { targets: ['tours'], tips: false }).targets,
    [],
  );
  assert.equal(normalize('situations', { tips: false }).tips, true);
});
