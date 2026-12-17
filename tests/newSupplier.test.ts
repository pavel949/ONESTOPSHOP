// Local demo Firestore only. All listing changes go through rule-bound clients.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, doc, getDocFromServer, getDocsFromServer, query, serverTimestamp,
  setDoc, where, type Firestore,
} from 'firebase/firestore';
import type {
  CatalogOffering, CatalogVertical, OfferingPricingUnit, ServiceProvider, ServiceProviderCategory,
} from '../src/types';
import { serviceOfferings, uniqueProviders } from '../src/domain/market';
import { changePublication, type SupplierListing } from '../src/services/supplierPublication';
import { federatedSearch } from '../src/utils/federatedSearch';

const run = Date.now().toString(36);
const ownerId = 'seller_' + run;
const verticalId = 'vertical_' + run;
const destinationId = 'bali';
let env: RulesTestEnvironment;
let seller: Firestore, reviewer: Firestore, reviewer2: Firestore, guest: Firestore;
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: { host: host.split(':')[0], port: Number(host.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') },
  });
  const member = (uid: string) => env.authenticatedContext(uid, {
    email: uid + '@example.test', email_verified: true,
  }).firestore() as unknown as Firestore;
  seller = member(ownerId);
  reviewer = member('first_' + run);
  reviewer2 = member('second_' + run);
  guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    for (const uid of ['first_' + run, 'second_' + run]) {
      await setDoc(doc(db, 'admins', uid), { uid, active: true });
    }
    await setDoc(doc(db, 'catalogVerticals', verticalId), { id: verticalId, group: 'services', isActive: true, subcategories:['Demo'], attributeSchema:[] });
  });
});
after(async () => env?.cleanup());

type Kind = { category: ServiceProviderCategory } | { pricingUnit: OfferingPricingUnit };
async function draft(id: string, kind: Kind, vertical = verticalId) {
  const provider = 'category' in kind;
  const table = provider ? 'serviceProviders' : 'catalogOfferings';
  const ref = (db: Firestore) => doc(db, table, id);
  await setDoc(ref(seller), {
    id, ownerId, destinationId, approvalStatus: 'pending', description: 'Synthetic listing', priceAmount: 20,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...kind,
    ...(provider ? { name: 'Draft ' + id, priceRate: '$20 / Session', rating: 0, verifiedBadge: false } : {
      title: 'Draft ' + id, area: 'Demo', verticalId: vertical, subcategory: 'Demo', durationLabel: '1 hour',
      capacity: 2, highlights: [], image: 'local://demo', customAttributes: {}, managedByInHouseTeam: false,
    }),
  });
  const read = async (db: Firestore) => {
    const row = (await getDocFromServer(ref(db))).data() as SupplierListing;
    assert.equal(row.ownerId, ownerId);
    return row;
  };
  const check = async (status: SupplierListing['approvalStatus'], priceAmount: number) => {
    const row = await read(seller);
    assert.equal(row.approvalStatus, status);
    assert.equal(row.priceAmount, priceAmount);
    if ('name' in row && 'category' in kind) {
      assert.equal(row.category, kind.category);
      assert.equal(row.verifiedBadge, status === 'approved');
      assert.equal(row.priceRate, '$' + priceAmount + ' / Session');
    } else if ('pricingUnit' in row && 'pricingUnit' in kind) {
      assert.equal(row.pricingUnit, kind.pricingUnit);
    } else assert.fail('Listing type changed');
    const snapshot = await getDocsFromServer(query(collection(guest, table), where('approvalStatus', '==', 'approved')));
    const rows = snapshot.docs.map(s => s.data());
    const live = status === 'approved';
    assert.equal(snapshot.docs.some(s => s.id === id), live);
    const providers = provider ? uniqueProviders(rows as ServiceProvider[], [], destinationId) : [];
    const offerings = provider ? [] : serviceOfferings(rows as CatalogOffering[], [
      (await getDocFromServer(doc(guest, 'catalogVerticals', verticalId))).data() as CatalogVertical,
    ], destinationId);
    const hits = (destinationId: string, isRu: boolean) => Object.values(federatedSearch(id, {
      providers, offerings, serviceIds: new Set(offerings.map(o => o.id)),
      investments: [], charters: [], stays: [], situations: [], complexes: [],
    }, { destinationId, isRu, perGroup: 100 }).groups).flat().filter(h => h.id === id)
      .map(h => [h.group, h.title, h.priceUsd]);
    for (const ru of [true, false]) {
      assert.deepEqual(hits(destinationId, ru), live ? [['services', 'Updated ' + id, priceAmount]] : []);
      assert.deepEqual(hits('phuket', ru), []);
    }
    return row;
  };
  return { read, check };
}

const categories: ServiceProviderCategory[] = [
  'legal', 'tax', 'visa', 'cleaning', 'driver', 'tutor', 'fast_track', 'transfer', 'household', 'business', 'auto_rental',
];
const units: OfferingPricingUnit[] = ['per_trip', 'per_day', 'per_hour', 'per_person', 'per_visit', 'monthly'];
const scenarios: Kind[] = [...categories.map(category => ({ category })), ...units.map(pricingUnit => ({ pricingUnit }))];
for (const kind of scenarios) {
  const label = 'category' in kind ? kind.category : kind.pricingUnit;
  test(label + ' — reject, revise, resubmit, publish, withdraw', async () => {
    const id = label + '_' + run;
    const { read, check } = await draft(id, kind);
    await check('pending', 20);
    const pending = await read(reviewer);
    await changePublication(reviewer, pending, { type: 'reject' });
    const rejected = await check('rejected', 20);
    await assert.rejects(changePublication(reviewer, rejected, { type: 'approve' }), /stale/);
    await changePublication(seller, rejected, {
      type: 'edit', title: 'Updated ' + id, description: 'Revised fixture', priceAmount: 35,
    });
    const edited = await check('rejected', 35);
    await assert.rejects(changePublication(reviewer, rejected, { type: 'resubmit' }), /stale/);
    await assert.rejects(changePublication(seller, edited, { type: 'resubmit' }), { code: 'permission-denied' });
    await changePublication(reviewer, edited, { type: 'resubmit' });
    await check('pending', 35);
    // Identical status after resubmission must not revive the old approval snapshot.
    await assert.rejects(changePublication(reviewer, pending, { type: 'approve' }), /stale/);
    await changePublication(reviewer, await read(reviewer), { type: 'approve' });
    const live = await check('approved', 35);
    await assert.rejects(changePublication(reviewer, live, { type: 'reject' }), /stale/);
    await changePublication(reviewer, live, { type: 'withdraw' });
    await check('rejected', 35);
  });
}
test('simultaneous conflicting moderation decisions commit once', async () => {
  const { read } = await draft('race_' + run, { category: 'driver' });
  const row = await read(reviewer);
  const results = await Promise.allSettled([
    changePublication(reviewer, row, { type: 'approve' }),
    changePublication(reviewer2, row, { type: 'reject' }),
  ]);
  const winner = results.findIndex(result => result.status === 'fulfilled');
  assert.notEqual(winner, -1);
  const loser = results[1 - winner];
  assert.equal(loser.status, 'rejected');
  assert.match(loser.reason.message, /stale/);
  const final = await read(seller);
  assert.equal(final.approvalStatus, winner === 0 ? 'approved' : 'rejected');
  assert.ok('verifiedBadge' in final && final.verifiedBadge === (winner === 0));
});
test('missing vertical prevents approval while preserving the pending draft', async () => {
  const { read, check } = await draft('missing_' + run, { pricingUnit: 'monthly' }, 'absent_' + run);
  await assert.rejects(changePublication(reviewer, await read(reviewer), { type: 'approve' }), /inactive/);
  await check('pending', 20);
});
