import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { applyOfferEdits, cleanOfferEdit, isEditableCardId, listingForm, listingPatch } from '../src/domain/offerEdits';
import { trips, findTrips, setShownTrips } from '../src/data/phuketTrips';
import { phuketServices, setShownServices, shownServices } from '../src/data/phuketServices';

const all = { destination: 'phuket', niche: 'all', query: '', sub: 'All', trail: [], duration: 'all', pricing: 'all', order: 'recommended', blocked: false, transfer: false };

test('an edit validates text, price, image and visibility', () => {
  const ok = cleanOfferEdit({ titleRu: '  Слоны  ', textEn: '', priceThb: '3 100', image: 'https://cdn.example.com/a.webp', hidden: true });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.edit, { titleRu: 'Слоны', priceThb: 3100, image: 'https://cdn.example.com/a.webp', hidden: true });
  assert.deepEqual(cleanOfferEdit({ priceThb: null }).edit, { priceThb: null });
  const bad = cleanOfferEdit({ titleRu: 'x', priceThb: -5, image: 'http://insecure.example.com/a.jpg', textRu: 'a'.repeat(2001) });
  assert.deepEqual(bad.errors.sort(), ['image', 'priceThb', 'textRu', 'titleRu']);
  assert.equal(isEditableCardId('hkt_trip_elephant-care'), true);
  assert.equal(isEditableCardId('hkt_ref_airport'), true);
  assert.equal(isEditableCardId('stays_1'), false);
});

test('edits change only the named fields and hidden cards leave the storefront', () => {
  const id = 'hkt_trip_elephant-care';
  const before = trips.find((r) => r.id === id)!;
  const rows = applyOfferEdits(trips, { [id]: { priceThb: 3200, titleEn: 'Elephant care morning' }, hkt_trip_canopy: { hidden: true } });
  const after = rows.find((r) => r.id === id)!;
  assert.equal(after.price, 3200);
  assert.equal(after.en, 'Elephant care morning');
  assert.equal(after.ru, before.ru);
  assert.equal(after.detailRu, before.detailRu);
  setShownTrips(rows);
  try {
    const shown = findTrips(all).map((r) => r.id);
    assert.ok(!shown.includes('hkt_trip_canopy'));
    assert.ok(findTrips({ ...all, query: 'Elephant care morning' }).some((r) => r.id === id));
  } finally {
    setShownTrips(trips);
  }
  assert.ok(findTrips(all).some((r) => r.id === 'hkt_trip_canopy'));

  setShownServices(applyOfferEdits(phuketServices, { hkt_ref_airport: { hidden: true }, hkt_ref_clean: { priceThb: null } }));
  try {
    assert.ok(!shownServices().some((s) => s.id === 'hkt_ref_airport'));
    assert.equal(shownServices().find((s) => s.id === 'hkt_ref_clean')!.price, null);
  } finally {
    setShownServices(phuketServices);
  }
});

test('listing patches match each collection validator', () => {
  const base = { title: 'Sunset catamaran', titleRu: 'Катамаран на закате', description: 'Four hours at sea.', descriptionRu: 'Четыре часа в море.',
    price: '420', price2: '', unit: 'per_trip', durationLabel: '4 h', capacity: '12', image: 'https://cdn.example.com/b.webp', approvalStatus: 'approved' as const, featuredPriority: '' };
  const off = listingPatch('catalogOfferings', base);
  assert.deepEqual(off.errors, []);
  assert.equal(off.patch.priceAmount, 420);
  assert.equal(off.patch.pricingUnit, 'per_trip');
  assert.equal(off.patch.capacity, 12);
  assert.ok(!('featuredPriority' in off.patch));

  const prov = listingPatch('serviceProviders', { ...base, unit: 'per hour' });
  assert.deepEqual(prov.errors, []);
  assert.equal(prov.patch.name, 'Sunset catamaran');
  assert.equal(prov.patch.nameRu, 'Катамаран на закате');
  assert.ok(!('title' in prov.patch) && !('capacity' in prov.patch));

  assert.deepEqual(listingPatch('charters', base).errors, ['price2']);
  const ch = listingPatch('charters', { ...base, price2: '2 500' });
  assert.equal(ch.patch.pricePerDay, 420);
  assert.equal(ch.patch.pricePerWeek, 2500);

  const st = listingPatch('stays', { ...base, price: '0', price2: '3000' });
  assert.deepEqual(st.errors, []);
  assert.ok(!('titleRu' in st.patch) && !('capacity' in st.patch));
  assert.equal(st.patch.pricePerNight, 0);
  assert.equal(st.patch.pricePerMonth, 3000);

  const bad = listingPatch('catalogOfferings', { ...base, title: 'x', price: '0', unit: 'per_week', capacity: '0', approvalStatus: 'live' as never });
  assert.deepEqual(bad.errors.sort(), ['approvalStatus', 'capacity', 'price', 'title', 'unit']);

  const form = listingForm('serviceProviders', { name: 'Driver', nameRu: 'Водитель', description: 'd', priceAmount: 30, priceRate: 'per day', approvalStatus: 'approved' });
  assert.equal(form.title, 'Driver');
  assert.equal(form.price, '30');
  assert.equal(form.unit, 'per day');
});

test('the public rule admits only the edit fields', () => {
  const rules = readFileSync('firestore.rules', 'utf8');
  const block = rules.slice(rules.indexOf('match /offerEdits/{cardId}'), rules.indexOf('match /catalogOfferings/{offeringId}'));
  assert.match(block, /allow create, update: if isAdmin\(\)/);
  assert.match(block, /hasOnly\(\['id', 'titleRu', 'titleEn', 'textRu', 'textEn', 'priceThb', 'image', 'hidden', 'updatedBy', 'updatedAt'\]\)/);
  assert.doesNotMatch(block, /commission|supplier|contact|phone|email/i);
});
