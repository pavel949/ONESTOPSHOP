import assert from 'node:assert/strict';
import test from 'node:test';
import {
  emptyPreferences, invalidServiceTime,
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

test('pickup and delivery requests use destination date and reject elapsed times',()=>{
  const now=new Date('2028-05-01T17:15:00Z')
  assert.ok(invalidServiceTime('2028-05-01','23:59','phuket',now))
  assert.ok(invalidServiceTime('2028-05-02','00:15','phuket',now))
  assert.ok(!invalidServiceTime('2028-05-02','00:16','phuket',now))
  assert.ok(invalidServiceTime('2028-05-02','00:16','bali',now))
  assert.ok(invalidServiceTime('2028-05-03','24:00','bali',now))
  assert.ok(!invalidServiceTime('2028-05-03','','bali',now))
})

test('fulfillment instructions remain specific to each order kind',()=>{
  const prefs={...emptyPreferences,returnTime:'14:00',occasion:'Wedding',substitution:'none' as const,photoRequested:true}
  const flowers=supplierNotes('flowers','phuket','Lobby',prefs,'',en).text
  assert.match(flowers,/Wedding.*No substitutions.*bouquet photo/)
  assert.doesNotMatch(flowers,/14:00/)
  const car=supplierNotes('vehicle','phuket','Airport',prefs,'',en).text
  assert.match(car,/14:00 \(Asia\/Bangkok\)/)
  assert.doesNotMatch(car,/Wedding|bouquet|substitution/)
})
