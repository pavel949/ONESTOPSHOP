import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingActionCopy, bookingModeCopy, bookingModeFor, inventoryCopy, propertyClassCopy, staySearchParams } from '../src/domain/stayPresentation';

test('booking mode is instant only when the listing is configured and matched live', () => {
  assert.equal(bookingModeFor(true, true), 'instant');
  assert.equal(bookingModeFor(true, false), 'request');
  assert.equal(bookingModeFor(false, true), 'request');
  assert.deepEqual(bookingModeCopy('instant'), { ru: 'Мгновенное бронирование', en: 'Instant booking' });
  assert.deepEqual(bookingActionCopy('request'), { ru: 'Запросить доступность', en: 'Request to book' });
});

test('mixed accommodation inventory has explicit category and unit semantics', () => {
  assert.deepEqual(propertyClassCopy('condo'), { ru: 'Кондо', en: 'Condo' });
  assert.deepEqual(propertyClassCopy('villa'), { ru: 'Вилла', en: 'Villa' });
  assert.deepEqual(propertyClassCopy('resort'), { ru: 'Резорт', en: 'Resort' });
  assert.deepEqual(propertyClassCopy('hotel'), { ru: 'Отель', en: 'Hotel' });
  assert.deepEqual(inventoryCopy('hotel', true), { ru: 'Категория номера', en: 'Room category' });
  assert.deepEqual(inventoryCopy('villa', false), { ru: 'Отдельная вилла', en: 'Private villa' });
});

test('opening a stay preserves the current search dates, guests, and unrelated query state', () => {
  const query = staySearchParams('?dest=phuket&tab=stays&q=kata', '2027-01-08', '2027-01-15', 4);
  const params = new URLSearchParams(query);
  assert.equal(params.get('arrival'), '2027-01-08');
  assert.equal(params.get('departure'), '2027-01-15');
  assert.equal(params.get('stayGuests'), '4');
  assert.equal(params.get('q'), 'kata');
});
