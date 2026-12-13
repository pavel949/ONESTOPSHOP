import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDeliveryPoint as parse,
  mapUrl,
  isDeliveryPoint,
} from '../src/domain/deliveryPoint';
test('explicit pin, not camera or driving origin', () => {
  const point = { lat: 7.9, lng: 98.3 };
  for (const text of [
    '7.9, 98.3',
    mapUrl(point),
    'https://www.google.co.th/maps/place/name/@1,2,15z/data=!3d7.9!4d98.3',
    'https://maps.google.com/?origin=1,2&destination=7.9,98.3',
  ])
    assert.deepEqual(parse(text), point);
  assert.deepEqual(parse('-90;180'), { lat: -90, lng: 180 });
});
test('no guesses from ambiguous or invalid addresses', () => {
  for (const text of [
    '91,0',
    '2,-181',
    'https://maps.app.goo.gl/random',
    'https://www.google.com/maps/@1,2,12z',
    'https://other.test/maps?q=1,2',
    '1,2,3',
    'NaN,2',
    '',
  ])
    assert.equal(parse(text), undefined);
  for (const point of [
    { lat: '1', lng: 2 },
    { lat: 1, lng: 2, extra: true },
    { lat: 1, lng: Infinity },
    null,
  ])
    assert.equal(isDeliveryPoint(point), false);
});
