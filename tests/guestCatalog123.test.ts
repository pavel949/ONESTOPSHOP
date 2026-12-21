import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {CatalogOffering} from '../src/types';
import {guestCatalogOfferings} from '../src/domain/guestCatalog';

test('production storefront excludes synthetic offers; AI Studio preview keeps them', () => {
  const sample = {id: 'sample', sample: true} as CatalogOffering;
  const real = {id: 'real', sample: false} as CatalogOffering;
  const legacy = {id: 'legacy'} as CatalogOffering;
  const inventory = [sample, real, legacy];
  assert.deepEqual(guestCatalogOfferings(inventory), [real, legacy]);
  assert.deepEqual(guestCatalogOfferings([sample]), []);
  assert.equal(guestCatalogOfferings(inventory, true), inventory);
});
