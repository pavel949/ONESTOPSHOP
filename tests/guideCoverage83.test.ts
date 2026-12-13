import assert from 'node:assert/strict';
import test from 'node:test';
import { starterGuides } from '../src/data/islandGuides';
import {
  topics,
  guideDestination,
  safeLink,
  selectGuides,
} from '../src/domain/guides';
import { marketRoute } from '../src/domain/marketHubs';

test('Each guide topic has content and commerce topics point to working route definitions', () => {
  for (const topic of topics) {
    assert.ok(
      selectGuides(starterGuides, '', topic, '', '', '', []).length,
      topic,
    );
  }
  for (const topic of ['Транспорт', 'Отдых', 'Яхты', 'Рестораны', 'Доставка']) {
    const target = guideDestination(topic);
    assert.ok(target && marketRoute(target[0]), topic);
  }
  for (const row of starterGuides) assert.ok(safeLink(row.source), row.id);
});
test('Every starter district includes a distinct itinerary, transport and weather advice', () => {
  const districts = starterGuides.filter((g) => g.kind === 'Район');
  assert.equal(districts.length, 19);
  const routes = new Set<string>();
  for (const g of districts) {
    const parts = g.body.split('Как спланировать поездку\n');
    assert.ok(
      parts[1]?.includes('Транспорт и встреча с водителем') &&
        parts[1].includes('Погода и безопасность'),
      g.id,
    );
    routes.add(parts[1].split('\n')[0]);
  }
  assert.equal(routes.size, districts.length);
});
