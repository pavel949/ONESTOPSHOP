import {marketParams,marketPath} from '../src/domain/marketHubs';
// The whole catalogue must hang together: category -> subcategory -> card, district -> project -> home.
import assert from 'node:assert/strict';
import test from 'node:test';
import {buildSeedCatalogOfferings, buildSeedCatalogVerticals, buildSeedStructure} from '../src/data/seedCatalog';
import {buildShowcaseOffers, showcaseVerticals} from '../src/data/seedShowcase';
import {findCards, homes} from '../src/data/bangGuide';
import {trips} from '../src/data/phuketTrips';
import {phuketAreas} from '../src/data/phuketAreas';
import {phuketPlaces} from '../src/data/areas';
import {areaKey, canonicalArea, homeInDistricts, inDistricts, phuketDistricts} from '../src/domain/areaNames';
import {canonicalSubcategory, subcategoryRu} from '../src/domain/catalogTaxonomy';
import {managed} from '../src/domain/configuredHomes';
import {managedResales} from '../src/domain/managedResales';
import {monthly, niches, parentHub} from '../src/domain/marketHubs';
import {districtFilter, serviceNode, services, tourRoots} from '../src/domain/marketTree';
import {guestCatalogOfferings} from '../src/domain/guestCatalog';
import type {CatalogOffering, CatalogVertical} from '../src/types';

const verticals = new Map<string, CatalogVertical>();
for (const v of [...buildSeedCatalogVerticals(), ...showcaseVerticals]) {
  assert.ok(!verticals.has(v.id), `vertical ${v.id} is declared twice`);
  verticals.set(v.id, v);
}
const offers: CatalogOffering[] = [...buildSeedCatalogOfferings('owner'), ...buildShowcaseOffers()];

test('every offer sits in a declared vertical and one of its subcategories', () => {
  assert.equal(new Set(offers.map(o => o.id)).size, offers.length, 'offer ids repeat');
  for (const o of offers) {
    const v = verticals.get(o.verticalId);
    assert.ok(v, `${o.id}: unknown vertical ${o.verticalId}`);
    assert.ok(v.subcategories.includes(o.subcategory), `${o.id}: ${o.verticalId} has no "${o.subcategory}"`);
  }
  for (const trip of trips) assert.ok(verticals.get(trip.vertical)?.subcategories.includes(trip.sub), `${trip.id}: ${trip.sub}`);
});

test('every subcategory has a Russian name and every service one has a place in the services tree', () => {
  for (const v of verticals.values()) for (const sub of v.subcategories) {
    assert.ok(subcategoryRu[sub], `${v.id}/${sub} has no Russian name`);
    if (v.group === 'services') assert.ok(serviceNode({subcategory: sub, title: ''} as CatalogOffering), `${v.id}/${sub} falls into Other services`);
  }
  const leaves = services.map(s => s.path.map(n => n.id).join('/'));
  assert.equal(new Set(leaves).size, leaves.length);
});

test('names saved before the clean-up show under the current subcategory without touching stored rows', () => {
  const old = {...offers[0], id: 'old', verticalId: 'flowers', subcategory: 'Peonies'};
  const [shown] = guestCatalogOfferings([old]);
  assert.equal(shown.subcategory, 'Bouquet delivery');
  assert.equal(old.subcategory, 'Peonies');
  for (const v of verticals.values()) for (const sub of v.subcategories) assert.equal(canonicalSubcategory(v.id, sub), sub);
});

test('a scooter in the shared car and motorbike category is listed with motorbikes', () => {
  const root = (title: string) => serviceNode({subcategory: 'Car & Motorbike Rental', title} as CatalogOffering)?.path[0].id;
  assert.equal(root('Honda Click scooter'), 'bikes');
  assert.equal(root('Toyota Yaris'), 'cars');
});

test('every niche link opens an existing category', () => {
  const known = new Set<string>([
    ...verticals.keys(),
    ...services.map(s => s.category),
    ...tourRoots.map(r => r.id),
    'events',
    'hub:yachts',
    'hub:tours',
    'hub:family',
    'hub:sports',
    'hub:attractions',
    'cleaning',
  ]);
  for (const [hub, slug, , , key, value] of [...niches, monthly]) {
    assert.ok(parentHub(hub), slug);
    // Calendar entries come from the editorial CMS, not a supplier vertical.
    if (slug==='events'){
      assert.deepEqual([hub,key,value],['experiences','exp','events']);
      const path='/phuket/experiences/events';
      const params=marketParams(path,'?exp=shows_events');
      assert.equal(params.get('exp'),'events');
      assert.equal(marketPath(params),path);
    }else if (key === 'svc' || key === 'exp') assert.ok(known.has(value), `${slug} points to ${value}`);
  }
  assert.equal(new Set(niches.map(n => n[1])).size, niches.length);
});

test('one spelling per district, in every language', () => {
  for (const name of phuketDistricts) assert.equal(canonicalArea(name), name);
  for (const place of phuketPlaces) {
    const names = new Set([place.name, place.point[2]].map(areaKey));
    assert.equal(names.size, 1, `${place.id}: ${[...names].join(' / ')}`);
  }
  for (const area of [...phuketAreas.map(a => a.area), ...homes.map(h => h.area ?? 'Bangtao')])
    assert.ok(phuketDistricts.includes(area), area);
  const rows = [{area: 'Чалонг'}, {area: 'Chalong'}, {area: 'Банг-Тао / Airport'}, {area: 'Пхукет'}, {area: ''}];
  assert.deepEqual(districtFilter(rows, []).options, ['Airport', 'Bangtao', 'Chalong']);
  const filter = districtFilter(rows, ['Чалонг']);
  assert.deepEqual(rows.map(filter.matches), [true, true, false, true, false]);
  assert.ok(inDistricts('Island-wide', ['Kamala']));
});

test('apartments, resales and district filters all reach their project', () => {
  const ids = new Set(homes.map(h => h.id));
  assert.equal(ids.size, homes.length);
  assert.equal(new Set(managed.map(u => u.id)).size, managed.length);
  for (const u of managed) assert.ok(ids.has(u.project), `${u.id} has no project`);
  for (const s of managedResales) assert.ok(ids.has(s.project), `${s.id} has no project`);
  for (const h of homes) for (const area of [h.area ?? 'Bangtao', ...(h.searchAreas ?? [])]) {
    assert.ok(phuketDistricts.includes(area), `${h.id}: ${area}`);
    assert.ok(findCards('homes', '', area).some(c => c.id === h.id), `${h.id} is missing in ${area}`);
    assert.ok(homeInDistricts(h, [area]));
  }
});

test('demo units, buildings and phases belong to the same project', () => {
  const s = buildSeedStructure('owner');
  const projects = new Set(s.properties.map(p => p.id));
  const owner = new Map([...s.buildings, ...s.phases, ...s.unitTypes].map(x => [x.id, x.propertyId]));
  for (const row of [...s.unitTypes, ...s.units, ...s.phases, ...s.buildings]) assert.ok(projects.has(row.propertyId), row.id);
  for (const u of [...s.unitTypes, ...s.units]) for (const link of [u.buildingId, u.phaseId, 'typeId' in u ? u.typeId : undefined])
    if (link) assert.equal(owner.get(link), u.propertyId, `${u.id} -> ${link}`);
});

test('every unit that names a building belongs to a building record of its project', () => {
  const structure = buildSeedStructure('owner');
  const known = new Set(structure.buildings.map((b) => b.propertyId + '/' + b.name));
  const projects = new Set(structure.properties.map((p) => p.id));
  assert.ok(structure.unitTypes.length);
  for (const u of structure.unitTypes) {
    assert.ok(projects.has(u.propertyId), u.id);
    if (u.building) assert.ok(known.has(u.propertyId + '/' + u.building), u.id + ' → ' + u.building);
  }
});
