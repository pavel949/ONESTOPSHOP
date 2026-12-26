import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buyRequest } from '../src/domain/homeHero';
import { stayThenBuy } from '../src/domain/homeStays';
import { managedResales } from '../src/domain/managedResales';
import type { ProjectRow } from '../src/domain/projectShowcase';

test('a buyer’s own words become purchase filters', () => {
  const condo = buyRequest('Condo in Bang Tao')!;
  assert.deepEqual([condo.areas, condo.homeTypes, condo.kinds], [['Bangtao'], ['condo'], []]);
  const villa = buyRequest('Новостройка, вилла')!;
  assert.deepEqual([villa.areas, villa.homeTypes, villa.kinds], [[], ['villa'], ['new_build']]);
  assert.equal(buyRequest('zzzz999'), undefined);
});

test('stay-then-buy offers only homes that are open for rent and still for sale', () => {
  const row = (id: string, extra = {}) => ({ id, key: id, title: id, visible: true, ...extra }) as unknown as ProjectRow;
  const rows = [row('the-title-heritage-bang-tao'), row('capri')];
  const homes = stayThenBuy(managedResales, rows);
  assert.ok(homes.some((h) => h.id === 'H608' && h.beach === 2400));
  assert.ok(homes.every((h) => h.project === 'the-title-heritage-bang-tao'), 'a sale-only home is not offered for a stay');
  assert.deepEqual(stayThenBuy([], rows), [], 'sold: the section goes away');
  assert.deepEqual(stayThenBuy(managedResales, [row('the-title-heritage-bang-tao', { visible: false })]), []);
  assert.deepEqual(stayThenBuy(managedResales, [row('the-title-heritage-bang-tao', { setting: { rent: false } })]), []);
});
