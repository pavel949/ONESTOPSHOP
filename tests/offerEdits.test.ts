import assert from 'node:assert/strict';
import { test } from 'node:test';
import { siteCardRecord } from '../src/domain/siteCards';
import { readFileSync } from 'node:fs';
import { applyOfferEdits, cleanOfferEdit, isEditableCardId } from '../src/domain/offerEdits';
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

test('the public rule admits only the edit fields', () => {
  const rules = readFileSync('firestore.rules', 'utf8');
  const block = rules.slice(rules.indexOf('match /offerEdits/{cardId}'), rules.indexOf('match /catalogOfferings/{offeringId}'));
  assert.match(block, /allow create, update: if isAdmin\(\)/);
  assert.match(block, /hasOnly\(\['id', 'titleRu', 'titleEn', 'textRu', 'textEn', 'priceThb', 'image', 'hidden', 'updatedBy', 'updatedAt'\]\)/);
  assert.doesNotMatch(block, /commission|supplier|contact|phone|email/i);
});

test('materializing existing enquiry cards preserves IDs, prices, wording and visibility', () => {
  for (const rows of [trips, phuketServices]) {
    const records = Object.fromEntries(rows.map(row => {
      const record = siteCardRecord(row.id);
      assert.ok(record, row.id);
      return [row.id, record];
    }));
    // Generic arrays have different metadata; compare each homogeneous array.
    if (rows === trips) assert.deepEqual(applyOfferEdits(trips, records), trips);
    else assert.deepEqual(applyOfferEdits(phuketServices, records), phuketServices);
  }
  assert.equal(siteCardRecord('not-an-existing-card'), undefined);
});
