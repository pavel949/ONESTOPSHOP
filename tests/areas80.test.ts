import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { areas, airportDistance, selectGuides } from '../src/domain/guides';
import { beaches, starterGuides } from '../src/data/islandGuides';
import { phuketPlaces } from '../src/data/areas80';

test('Every area has one guide, a plausible Phuket landmark, and a cited picture or no picture', () => {
  const districts = starterGuides.filter((row) => row.kind === 'Район');
  assert.equal(districts.length, 19);
  assert.equal(new Set(districts.map((row) => row.area)).size, 19);
  assert.equal(districts.filter((row) => row.image).length, 19);
  for (const area of areas.slice(1)) {
    const guide = districts.find((g) => g.area === area);
    assert.ok(guide, area);
    const [lat, lng, english, filename, author, license] = beaches[guide.id];
    assert.ok(lat > 7.7 && lat < 8.25 && lng > 98.2 && lng < 98.45, area);
    assert.ok(airportDistance(lat, lng) > 0 && airportDistance(lat, lng) < 60);
    assert.ok(guide.body.length > 350 && guide.source.startsWith('https://'));
    if (guide.image) {
      assert.ok(filename && author && existsSync('public' + guide.image));
      assert.match(license, /^(by(-sa)?\/[234]\.0)?$/);
    } else assert.equal(filename, '');
    const aliases = phuketPlaces.find((p) => p.name === area)?.aliases ?? [];
    for (const q of [english, area, ...aliases]) {
      assert.deepEqual(
        selectGuides(starterGuides, q, '', '', 'Район', '', []).map(
          (x) => x.id,
        ),
        [guide.id],
        q,
      );
    }
  }
});
