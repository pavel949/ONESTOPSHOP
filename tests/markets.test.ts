import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicDestination, DEFAULT_PUBLIC_DESTINATIONS } from '../src/domain/markets';
import { destinationZone, destinationDay, registerDestinationZones } from '../src/domain/destinationClock';
import { validateDestination, validTimeZone } from '../src/domain/destinationPolicy';
import { SEED_DESTINATIONS } from '../src/data/seedCatalog';

const phuket = SEED_DESTINATIONS.find(d => d.id === 'phuket')!;

test('only Phuket is public by default; another destination becomes public only when marked', () => {
  assert.deepEqual(DEFAULT_PUBLIC_DESTINATIONS, ['phuket']);
  assert.equal(isPublicDestination({ id: 'phuket' }), true);
  assert.equal(isPublicDestination({ id: 'phuket', public: false }), true);
  assert.equal(isPublicDestination({ id: 'koh-samui' }), false);
  assert.equal(isPublicDestination({ id: 'koh-samui', public: true }), true);
  assert.equal(isPublicDestination({ id: 'koh-samui', public: false }), false);
});

test('a destination timezone is validated and drives the destination clock', () => {
  assert.ok(validTimeZone('Asia/Bangkok'));
  assert.equal(validTimeZone('Mars/Olympus'), false);
  assert.equal(validTimeZone('../../etc'), false);
  assert.throws(() => validateDestination({ ...phuket, id: 'samui', timeZone: 'Not/AZone' }), /timezone/);
  assert.throws(() => validateDestination({ ...phuket, id: 'samui', public: 'yes' as unknown as boolean }), /visibility/);
  validateDestination({ ...phuket, id: 'samui', timeZone: 'Asia/Bangkok', public: true });
  assert.equal(destinationZone('unknown-city'), 'UTC');
  registerDestinationZones([{ id: 'samui', timeZone: 'Asia/Bangkok' }, { id: 'bad', timeZone: 'Nope/Nope' }]);
  assert.equal(destinationZone('samui'), 'Asia/Bangkok');
  assert.equal(destinationZone('bad'), 'UTC');
  assert.equal(destinationDay('samui', new Date('2026-12-18T17:30:00Z')), '2026-12-19');
});
