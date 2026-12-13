import { test } from 'node:test';
import assert from 'node:assert/strict';
import { profilePhone } from '../src/domain/profilePhone';

test('optional international phone preserves number and normalises user formatting', () => {
  assert.equal(profilePhone('   '), '');
  assert.equal(profilePhone('+1 (202) 555-0123'), '+12025550123');
  assert.equal(profilePhone('+66\u00a081 234 5678'), '+66812345678');
  assert.equal(profilePhone('+12345678'), '+12345678');
  assert.equal(profilePhone('+123456789012345'), '+123456789012345');
});
test('rejects partial phone numbers, malformed prefixes and extensions', () => {
  for (const phone of [
    'abc',
    '000',
    '0812345678',
    '+0 23456789',
    '+1234567',
    '++12345678',
    '+1 (202 5550123',
    '+1 202 5550123 ext 3',
    '+1234567890123456',
  ])
    assert.equal(profilePhone(phone), null, phone);
});
