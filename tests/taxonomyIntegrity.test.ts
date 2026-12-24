// One place that proves districts, projects, units, categories and links agree with each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { homes } from '../src/data/bangGuide';
import managedHomes from '../src/data/managedHomes.json';
import villas from '../src/data/layantara.json';
import { managedPortfolio, portfolioSales } from '../src/data/managedPortfolio';
import { phuketAreas } from '../src/data/phuketAreas';
import { phuketPlaces } from '../src/data/areas';
import {
  SEED_DESTINATIONS, buildSeedCatalogOfferings, buildSeedCatalogVerticals, buildSeedCharters,
  buildSeedInvestments, buildSeedProviders, buildSeedStays, buildSeedStructure,
} from '../src/data/seedCatalog';
import { buildShowcaseOffers, showcaseVerticals } from '../src/data/seedShowcase';
import { areaChoices, areaKey, areaLabel, areaStartsLike, canonicalArea, districts, phuketDistricts } from '../src/domain/areaNames';
import { niches } from '../src/domain/marketHubs';
import { districtFilter, primaryServices, serviceNode, tourRoot, tourRoots } from '../src/domain/marketTree';
import { HOME_AREA_GUIDES } from '../src/components/HomeNeighbourhoods';
import { SERVICE_GROUPS_META } from '../src/utils/platformRegistries';
import type { CatalogOffering } from '../src/types';

const ru = (a: string) => a, en = (_: string, b: string) => b;
const structure = buildSeedStructure('o');
const offers = [...buildSeedCatalogOfferings('o'), ...buildShowcaseOffers()];
const verticals = [...buildSeedCatalogVerticals(), ...showcaseVerticals];
const rows = [
  ...structure.properties, ...buildSeedStays('o'), ...buildSeedProviders('o'), ...buildSeedCharters('o'),
  ...buildSeedInvestments('o'), ...offers,
];
const isDistrict = (area: string) => districts.some((d) => areaKey(d.id) === areaKey(area));

test('every spelling belongs to exactly one district', () => {
  const owner = new Map<string, string>();
  for (const d of districts)
    for (const name of new Set([d.id, d.en, d.ru, ...d.aliases].map((n) => n.toLowerCase().replace(/[\s_-]/g, '')))) {
      assert.ok(!owner.has(name), `${name}: ${owner.get(name)} and ${d.id}`);
      owner.set(name, d.id);
    }
  for (const id of phuketDistricts) assert.ok(isDistrict(id), id);
  for (const place of phuketPlaces) for (const name of [place.name, ...place.aliases]) {
    if (name === 'Chalong Bay') continue;
    assert.equal(areaKey(name), areaKey(place.name), `${place.id}: ${name}`);
  }
});

test('a district reads the same however the record spells it', () => {
  for (const spelling of ['Bangtao', 'Bang Tao', 'Bang-Tao', 'Банг-Тао', 'Бангтао', 'บางเทา']) {
    assert.equal(areaLabel(spelling, en), 'Bang Tao');
    assert.equal(areaLabel(spelling, ru), 'Бангтао');
  }
  assert.equal(areaLabel('Choeng Thale', ru), 'Чернгталай');
  assert.equal(areaLabel('Bangtao / Layan', ru), 'Бангтао / Лаян');
  assert.equal(areaLabel('Ao Po Grand Marina', ru), 'Ao Po Grand Marina');
  assert.equal(areaLabel(undefined, ru), '');
  assert.equal(canonicalArea('Дом в Кату'), 'Дом в Кату');
  assert.ok(areaStartsLike('Chalong', 'чал') && areaStartsLike('Чалонг', 'Chal') && !areaStartsLike('Chalong', ''));
  assert.deepEqual(areaChoices(['Банг-Тао', 'Bang Tao', 'Rawai'], en), [['Банг-Тао', 'Bang Tao'], ['Rawai', 'Rawai']]);
});

test('district filter treats spellings as one choice and finds all of them', () => {
  const list = [{ area: 'Bangtao' }, { area: 'Банг-Тао' }, { area: 'Rawai' }, {}];
  const all = districtFilter(list, []);
  assert.deepEqual(all.options, ['Bangtao', 'Rawai']);
  const some = districtFilter(list, ['Bang Tao']);
  assert.deepEqual(some.active, ['Bangtao']);
  assert.equal(list.filter(some.matches).length, 2);
});

test('Phuket listings and projects sit in a known district', () => {
  const marina = new Set(['Ao Po Grand Marina']);
  for (const row of rows)
    if (row.destinationId === 'phuket' && row.area && !marina.has(row.area)) assert.ok(isDistrict(row.area), `${row.id}: ${row.area}`);
  for (const home of homes) assert.ok(home.area && isDistrict(home.area), home.id);
});

test('ids are unique and every destination exists', () => {
  const ids = [...rows, ...homes, ...managedPortfolio].map((r) => r.id);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  const destinations = new Set(SEED_DESTINATIONS.map((d) => d.id));
  for (const row of rows) assert.ok(destinations.has(row.destinationId), row.id);
});

test('units, buildings and phases point to a real parent', () => {
  const projects = new Set(homes.map((h) => h.id));
  for (const unit of managedPortfolio) assert.ok(projects.has(unit.project), unit.id);
  for (const sale of portfolioSales) assert.ok(managedPortfolio.some((u) => u.id === sale.id && u.project === sale.project), sale.id);
  const villaUnits = villas.flatMap((v) => v.units);
  assert.equal(new Set(villaUnits).size, villaUnits.length);
  assert.equal(new Set(managedHomes.map((u) => u.id)).size, managedHomes.length);

  const complexes = new Set(structure.properties.map((p) => p.id));
  const types = new Map(structure.unitTypes.map((t) => [t.id, t.propertyId]));
  const buildings = new Map(structure.buildings.map((b) => [b.id, b.propertyId]));
  const phases = new Map(structure.phases.map((p) => [p.id, p.propertyId]));
  for (const row of [...structure.unitTypes, ...structure.units, ...structure.buildings, ...structure.phases])
    assert.ok(complexes.has(row.propertyId), row.id);
  for (const unit of structure.units) {
    assert.equal(types.get(unit.typeId!), unit.propertyId, unit.id);
    if (unit.buildingId) assert.equal(buildings.get(unit.buildingId), unit.propertyId, unit.id);
    if (unit.phaseId) assert.equal(phases.get(unit.phaseId), unit.propertyId, unit.id);
  }
});

test('every published subcategory opens on a service or experience page', () => {
  const groups = new Map(verticals.map((v) => [v.id, v.group]));
  const listed = verticals.flatMap((v) => v.subcategories.map((subcategory) => ({ id: v.id, verticalId: v.id, subcategory }) as CatalogOffering));
  for (const row of [...offers, ...listed]) {
    const group = groups.get(row.verticalId);
    assert.ok(group, `${row.id}: unknown vertical ${row.verticalId}`);
    if (group === 'services') {
      const node = serviceNode(row);
      assert.ok(node, `${row.verticalId}/${row.subcategory}`);
      assert.ok(primaryServices.some((s) => s.id === node.path[0].id));
      if (['flowers'].includes(row.verticalId)) assert.equal(node.path[0].id, 'flowers');
      if (row.verticalId === 'fast_track') assert.equal(node.category, 'fast_track');
    } else assert.ok(tourRoots.includes(tourRoot(row.verticalId, row.subcategory, { id: '', ru: '', en: '' })), `${row.verticalId}/${row.subcategory}`);
  }
});

test('each service category belongs to one menu group, and each public link has its own address', () => {
  const categories = SERVICE_GROUPS_META.flatMap((g) => g.categories);
  assert.equal(new Set(categories).size, categories.length);
  for (const row of buildSeedProviders('o')) assert.ok(categories.includes(row.category), row.id);
  const links = niches.map((n) => `${n[0]}/${n[1]}`);
  assert.equal(new Set(links).size, links.length);
});

test('home district tiles open guides that exist', () => {
  for (const { guide, area } of HOME_AREA_GUIDES) {
    assert.equal(phuketAreas.find((g) => g.id === guide)?.area, area);
    assert.ok(existsSync(`public/guides/${guide}.webp`), guide);
  }
});
