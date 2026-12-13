import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyPreferences,
  fulfilmentKind,
  supplierNotes,
} from '../src/domain/serviceFulfilment71';

const en = (_: string, english: string) => english;
const ru = (russian: string) => russian;
test('Vehicle pickup and drop-off accompany both cars and bikes', () => {
  for (const root of ['cars', 'bikes']) {
    assert.equal(
      supplierNotes(
        fulfilmentKind(root),
        'phuket',
        ' Pier ',
        { time: '13:30', detail: 'Hotel' },
        ' Child seat ',
        en,
      ).text,
      'Pickup: Pier · Preferred time: 13:30 (Asia/Bangkok) · Return location: Hotel · Child seat',
    );
  }
});
test('Flower orders retain delivery timezone and card separately from other requests', () => {
  assert.equal(
    supplierNotes(
      fulfilmentKind('flowers'),
      'bali',
      'Lobby',
      { time: '10:00', detail: 'Congrats' },
      'White roses',
      ru,
    ).text,
    'Доставка: Lobby · Желаемое время: 10:00 (Asia/Makassar) · Открытка: Congrats · White roses',
  );
});
test('Ordinary services omit niche instructions and combined notes enforce server limit without truncation', () => {
  assert.equal(
    supplierNotes(
      fulfilmentKind('legal'),
      'phuket',
      '',
      { time: '10:00', detail: 'Private' },
      ' ok ',
      en,
    ).text,
    'ok',
  );
  assert.equal(
    supplierNotes(
      'service',
      'phuket',
      '',
      emptyPreferences,
      'x'.repeat(1000),
      en,
    ).tooLong,
    false,
  );
  const over = supplierNotes(
    'flowers',
    'phuket',
    'Reception',
    emptyPreferences,
    'x'.repeat(1000),
    en,
  );
  assert.ok(over.tooLong);
  assert.ok(over.text.length > 1000);
});
