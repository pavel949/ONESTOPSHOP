// Home showcase seeds: schema, idempotency and "at least five cards per rail" on the emulator.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { runShowcaseSeed, planShowcase } from '../scripts/seedShowcase';
import { buildShowcaseOffers, buildShowcaseReviews } from '../src/data/seedShowcase';
import { ratingIndex, recommendationShelf } from '../src/domain/catalogPresentation';

let env: RulesTestEnvironment;
let app: ReturnType<typeof initializeApp>;

const OFFER_KEYS = new Set([
  'offerType', 'id', 'destinationId', 'verticalId', 'subcategory', 'title', 'area', 'pricingUnit',
  'priceAmount', 'durationLabel', 'capacity', 'highlights', 'customAttributes', 'managedByInHouseTeam',
  'image', 'description', 'ownerId', 'approvalStatus', 'partnerId', 'calendarOwnership',
  'partnerConfirmationSlaHours', 'commissionOverridePct', 'featuredPriority', 'titleRu',
  'descriptionRu', 'highlightsRu', 'createdAt', 'updatedAt', 'sample',
]);
const EXPERIENCE = new Set(['sea_programs', 'tours_excursions', 'wellness_nature', 'food_culture', 'shows_events']);

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || '', /^127\.0\.0\.1:\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: { host: '127.0.0.1', port: Number(host!.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.clearFirestore();
  app = initializeApp({ projectId: 'demo-onestop' }, 'seed-showcase-test');
});
after(async () => {
  await deleteApp(app);
  await env.cleanup();
});

test('seed docs match the catalog and review shapes', () => {
  const offers = buildShowcaseOffers();
  assert.ok(offers.length >= 45);
  for (const o of offers) {
    for (const key of Object.keys(o)) assert.ok(OFFER_KEYS.has(key), `${o.id} has unknown key ${key}`);
    assert.ok(o.priceAmount > 0 && o.priceAmount <= 1000000, o.id);
    assert.ok(o.capacity >= 1 && o.capacity <= 500, o.id);
    assert.ok(o.description.length <= 2000 && o.durationLabel.length <= 60 && o.titleRu!.length <= 160, o.id);
    assert.ok(Object.keys(o.customAttributes).length <= 12, o.id);
    assert.ok(o.highlights.length <= 10 && o.highlightsRu!.length <= 10, o.id);
    assert.match(o.image, /^(https:\/\/|\/(?!\/))/, `${o.id} image must render publicly`);
    assert.equal(o.approvalStatus, 'approved');
  }
  const byVertical = new Map<string, number>();
  for (const o of offers) byVertical.set(o.verticalId, (byVertical.get(o.verticalId) || 0) + 1);
  for (const niche of [['sea_programs'], ['tours_excursions', 'wellness_nature'], ['restaurants', 'food_culture']])
    assert.ok(niche.reduce((n, v) => n + (byVertical.get(v) || 0), 0) >= 5, `experiences niche ${niche.join('+')}`);
  // Golf is an outdoor activity, not a show: it lives in wellness_nature.
  assert.ok((byVertical.get('shows_events') || 0) >= 4, 'experiences niche shows_events');
  for (const vertical of ['arrival_concierge', 'auto_rental', 'fast_track', 'flowers', 'property_care'])
    assert.ok((byVertical.get(vertical) || 0) >= 5, `services ${vertical}`);

  const reviews = buildShowcaseReviews(offers.map((o) => ({ id: o.id, title: o.titleRu! })));
  const perTarget = new Map<string, number>();
  for (const r of reviews) {
    assert.deepEqual(Object.keys(r).sort(), [
      'authorName', 'comment', 'createdAt', 'createdAtText', 'destinationId', 'id', 'rating', 'referenceId',
      'referenceType', 'sample', 'targetId', 'targetTitle', 'targetType', 'updatedAt', 'userId',
    ]);
    assert.ok(r.rating >= 1 && r.rating <= 5 && r.comment.length >= 3 && r.comment.length <= 1000, r.id);
    assert.ok(['booking', 'service_ticket'].includes(r.referenceType));
    assert.ok(r.id.length <= 120);
    perTarget.set(r.targetId, (perTarget.get(r.targetId) || 0) + 1);
  }
  assert.equal(perTarget.size, offers.length, 'every offer has reviews');
  for (const [id, n] of perTarget) assert.ok(n >= 3, `${id} has ${n} reviews`);
});

test('apply seeds once, is idempotent, and fills both home rails', async () => {
  const db = getFirestore(app);
  const first = await runShowcaseSeed(db, true, false);
  assert.equal(first.written!.offers, 50);
  assert.ok(first.written!.reviews >= 50 * 3);
  const second = await runShowcaseSeed(db, true, false);
  assert.equal(second.written!.offers + second.written!.reviews + second.written!.verticals, 0);

  // Anonymous visitor: rules allow listing approved offers and all reviews.
  const guest = env.unauthenticatedContext().firestore();
  const read = async (name: string, approvedOnly = false) => {
    const ref = approvedOnly ? query(collection(guest, name), where('approvalStatus', '==', 'approved')) : collection(guest, name);
    try { return (await getDocs(ref)).docs.map((d) => d.data() as any); }
    catch (e) { throw new Error(`${name} denied: ${(e as Error).message}`); }
  };
  const offers = await read('catalogOfferings', true); // same query as fetchCatalogOfferings
  const reviews = await read('reviews');
  const phuket = offers.filter((o) => o.destinationId === 'phuket' && o.approvalStatus === 'approved');
  const experiences = phuket.filter((o) => EXPERIENCE.has(o.verticalId));
  const services = phuket.filter((o) => !EXPERIENCE.has(o.verticalId));
  assert.ok(recommendationShelf(experiences, [], 'phuket').picks.length >= 5, 'experiences rail');
  assert.ok(recommendationShelf(services, [], 'phuket').picks.length >= 5, 'services rail');
  const shelf = recommendationShelf(experiences, [], 'phuket').picks;
  assert.ok(shelf.filter((o) => o.verticalId === 'sea_programs').length <= 2, 'at most two per vertical');

  assert.equal(ratingIndex(reviews).size, 0, 'sample rows never count as public ratings');
});

test('replacement updates sample catalog rows, creates missing rows and preserves partner rows', async () => {
  const db = getFirestore(app);
  const [sample, partner, missing] = buildShowcaseOffers();
  const ref = (id: string) => db.collection('catalogOfferings').doc(id);
  await Promise.all([
    ref(sample.id).update({title: 'Old sample'}),
    ref(partner.id).update({sample: false, title: 'Partner edit'}),
    ref(missing.id).delete(),
  ]);
  await runShowcaseSeed(db, true, true);
  const [updated, protectedRow, created] = await db.getAll(ref(sample.id), ref(partner.id), ref(missing.id));
  assert.equal(updated.get('title'), sample.title);
  assert.equal(protectedRow.get('title'), 'Partner edit');
  assert.equal(created.get('title'), missing.title);
});

test('plan never touches partner rows', () => {
  const plan = planShowcase({
    verticals: new Set(),
    offers: new Set(buildShowcaseOffers().map((o) => o.id)),
    reviews: new Set(),
    projects: [{ id: 'partner-project', title: 'Partner project' }],
  });
  assert.equal(plan.offers.length, 0);
  assert.ok(plan.reviews.some((r) => r.targetId === 'partner-project'));
  assert.ok(plan.reviews.every((r) => r.targetId.startsWith('off_show_') || r.targetId === 'partner-project'));
});
