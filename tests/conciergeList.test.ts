import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CONCIERGE_ITEMS, readConciergeItems } from '../src/conciergeList';

const item = (id: string) => ({ id, ru: 'Тур', en: 'Tour' });

test('a damaged saved list is dropped instead of breaking the page', () => {
  for (const raw of [null, '', '{', '{}', '[null,1,{"id":"a"}]', '[{"id":"a","ru":"","en":"x"}]']) {
    assert.deepEqual(readConciergeItems(raw), []);
  }
});

test('the list keeps only its own fields, valid prices and a bounded length', () => {
  const raw = JSON.stringify([{ ...item('a'), priceThb: 900, extra: 'x' }, { ...item('b'), priceThb: -5 }]);
  assert.deepEqual(readConciergeItems(raw), [{ ...item('a'), priceThb: 900 }, item('b')]);
  const many = JSON.stringify(Array.from({ length: 40 }, (_, i) => item('i' + i)));
  assert.equal(readConciergeItems(many).length, MAX_CONCIERGE_ITEMS);
});
