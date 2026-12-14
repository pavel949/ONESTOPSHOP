import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_DOCUMENT_IDS, isDemoDocument } from '../src/data/demoIds';
import { seedDocumentPaths } from '../src/data/seedPaths';

test('static demo id list matches the seed exactly', () => {
  const expected = seedDocumentPaths().filter((p) => p.length === 2).map((p) => p.join('/')).sort();
  const actual = Object.entries(DEMO_DOCUMENT_IDS).flatMap(([c, ids]) => ids.map((i) => `${c}/${i}`)).sort();
  assert.deepEqual(actual, expected, 'regenerate src/data/demoIds.ts from seedDocumentPaths()');
});

test('isDemoDocument is exact and collection-scoped', () => {
  const [collection, ...rest] = Object.entries(DEMO_DOCUMENT_IDS)[0].flat() as string[];
  const id = (DEMO_DOCUMENT_IDS[collection] as readonly string[])[0];
  assert.equal(isDemoDocument(collection, id), true);
  assert.equal(isDemoDocument('otherCollection', id), false);
  assert.equal(isDemoDocument(collection, id + '_x'), false);
  void rest;
});
