import test from 'node:test';
import assert from 'node:assert/strict';
import { starterGuides as rows, beaches } from '../src/data/islandGuides';
import {
  selectGuides,
  areas,
  topics,
  kinds,
  safeLink,
} from '../src/domain/guides';
import { phuketServices } from '../src/data/phuketServices';
import { findCards } from '../src/data/bangGuide';
import { existsSync } from 'node:fs';

test('Article identifiers, dates, links and service references', () => {
  assert.equal(new Set(rows.map((g) => g.id)).size, rows.length);
  for (const g of rows) {
    assert.ok(g.published > 0 && g.updated >= g.published);
    assert.ok(
      areas.includes(g.area) &&
        topics.includes(g.topic) &&
        kinds.includes(g.kind),
    );
    if (g.source) assert.ok(safeLink(g.source));
    if (g.image) assert.ok(existsSync('public' + g.image));
    for (const leaf of g.services.split(',').filter(Boolean))
      assert.ok(phuketServices.some((s) => s.leaf === leaf));
  }
  assert.equal(safeLink('javascript:void(0)'), false);
});
test('Location matching and subscriptions', () => {
  const bang = findCards('homes', '', beaches.bang[2]);
  assert.equal(bang.filter(c => (c.area ?? 'Bangtao') === 'Bangtao').length, 6);
  assert.deepEqual(bang.filter(c => c.area === 'Thep Krasattri').map(c => c.id), ['layantara-villa-resort']);
  assert.equal(bang.length, 7);
  assert.equal(findCards('homes', '', beaches.nai[2]).length, 1);
  assert.equal(findCards('homes', '', beaches.surin[2]).length, 0);
  for (const query of ['Лаян', 'Банг Тао', 'бангтао'])
    assert.deepEqual(
      selectGuides(rows, query, '', '', 'Район', '', []).map((g) => g.id),
      ['bang'],
    );
  assert.deepEqual(
    selectGuides(rows, '', '', '', '', 'Подписки', ['Школы', 'Камала']).map(
      (g) => g.id,
    ),
    [
      'bis-school',
      'headstart-city',
      'headstart-north',
      'uwc-school',
      'kamala',
      'school',
    ],
  );
  assert.equal(selectGuides(rows, '', '', '', '', 'Подписки', []).length, 0);
});
