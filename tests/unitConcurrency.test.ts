import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, type Firestore } from 'firebase/firestore';
import { buildListingBody, type ListingBody } from '../src/domain/unitListing';

type Api = typeof import('../src/services/unitListings') & { bindDb(store: Firestore): void };
const propertyId = 'property_' + randomUUID();
const sellerId = 'seller_' + randomUUID();
const operatorId = 'operator_' + randomUUID();
let env: RulesTestEnvironment;
let seller: Api, second: Api, operator: Api, visitor: Api;

// Bind the singleton imported by the real service to separate Firestore SDK
// clients. Only the project fixture bypasses the deployed rules under test.
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(host, /^(localhost|127\.0\.0\.1):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'properties', propertyId), {
      id: propertyId,
      title: 'Synthetic project',
      ownerId: operatorId,
      propertyClass: 'condo',
      dealModes: ['buy_resale'],
      approvalStatus: 'approved',
      legal: { rentalLicense: 'residential_only' },
    }),
  );
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
      export * from './src/services/unitListings';
      export { bindDb } from './src/firebase';
    `,
    },
    write: false,
    bundle: true,
    format: 'esm',
    platform: 'node',
    plugins: [
      {
        name: 'unit-test-db',
        setup(builder) {
          builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: import.meta.resolve('firebase/firestore'),
            external: true,
          }));
          builder.onLoad({ filter: /[/\\]src[/\\]firebase\.ts$/ }, () => ({
            contents: `
        export let db;
        export function bindDb(v){db=v}
        export const auth=null, OperationType={LIST:'list',WRITE:'write',UPDATE:'update',DELETE:'delete'};
        export function isBootstrappedAdmin(){return false}
        export function handleFirestoreError(e){throw e}
      `,
          }));
        },
      },
    ],
  });
  const moduleUrl =
    'data:text/javascript;base64,' +
    Buffer.from(result.outputFiles[0].text + '\n//# sourceURL=unit-sdk.mjs').toString('base64');
  async function context(uid?: string) {
    const module: Api = await import(moduleUrl + '#' + randomUUID());
    const client = uid
      ? env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' })
      : env.unauthenticatedContext();
    module.bindDb(client.firestore() as unknown as Firestore);
    return module;
  }
  [seller, second, operator, visitor] = await Promise.all([
    context(sellerId),
    context(sellerId),
    context(operatorId),
    context(),
  ]);
});
after(async () => {
  await env?.cleanup();
});

function listing(code: string, price = 200000, buildingId?: string): ListingBody {
  const result = buildListingBody({
    propertyId,
    uid: sellerId,
    propertyClass: 'condo',
    input: {
      unitCode: code, buildingId,
      bedrooms: 1,
      bathrooms: 1,
      areaSqm: 42,
      salePrice: price,
      tenure: 'leasehold_30',
      minStayDays: 30,
      pricePerMonth: 0,
      pricePerNight: 0,
    },
  });
  assert.ok(result.body);
  return result.body;
}
async function mine(client: Api, id: string) {
  const row = (await client.fetchMyListings(propertyId, sellerId)).find((unit) => unit.id === id);
  assert.ok(row);
  return row;
}
async function forReview(id: string) {
  const row = (await operator.fetchAllListings(propertyId)).find((unit) => unit.id === id);
  assert.ok(row);
  return row;
}
async function published(id: string) {
  return (await visitor.fetchApprovedListings(propertyId)).find((unit) => unit.id === id);
}

it('rejects stale approval and deletion after repricing, then publishes only the reviewed price', async () => {
  const first = listing('A-01'),
    updated = listing('A-01', 215000);
  await seller.saveUnitListing(first);
  const stale = await forReview(first.id);
  await seller.saveUnitListing(updated, await mine(seller, first.id));
  await assert.rejects(
    operator.moderateListing(propertyId, first.id, 'approved', stale),
    operator.ListingVersionConflict,
  );
  await assert.rejects(operator.removeListing(propertyId, first.id, stale), operator.ListingVersionConflict);
  assert.equal(await published(first.id), undefined);
  const fresh = await forReview(first.id);
  assert.equal(fresh.approvalStatus, 'pending');
  assert.deepEqual(fresh.offers, updated.offers);
  await operator.moderateListing(propertyId, first.id, 'approved', fresh);
  assert.deepEqual((await published(first.id))?.offers, updated.offers);
});

it('older tabs cannot revert a moderation decision or replace the listing as a new submission', async () => {
  const original = listing('A-02'),
    revision = listing('A-02', 270000);
  await seller.saveUnitListing(original);
  const stale = await mine(second, original.id);
  await operator.moderateListing(propertyId, original.id, 'approved', await forReview(original.id));
  await assert.rejects(second.saveUnitListing(revision, stale), second.ListingVersionConflict);
  await assert.rejects(second.removeListing(propertyId, original.id, stale), second.ListingVersionConflict);
  await assert.rejects(second.saveUnitListing(revision), second.ListingVersionConflict);
  assert.deepEqual((await published(original.id))?.offers, original.offers);
  await second.saveUnitListing(revision, await mine(second, original.id));
  assert.equal(await published(original.id), undefined);
  assert.equal((await forReview(original.id)).approvalStatus, 'pending');
  await seller.removeListing(propertyId, original.id, await mine(seller, original.id));
  assert.ok(!(await seller.fetchMyListings(propertyId, sellerId)).some((row) => row.id === original.id));
});

it('simultaneous price edits from independent SDK clients save exactly one revision', async () => {
  const first = listing('A-03');
  await seller.saveUnitListing(first);
  const contexts = [seller, second];
  const originals = await Promise.all(contexts.map((client) => mine(client, first.id)));
  const edits = [listing('A-03', 210000), listing('A-03', 220000)];
  const results = await Promise.allSettled(
    contexts.map((client, i) => client.saveUnitListing(edits[i], originals[i])),
  );
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  const loser = results.findIndex((result) => result.status === 'rejected');
  const rejected = results[loser];
  assert.ok(
    rejected.status === 'rejected' && rejected.reason instanceof contexts[loser].ListingVersionConflict,
  );
  assert.deepEqual((await forReview(first.id)).offers, edits[1 - loser].offers);
});

it('reusing the same ID after a deletion does not allow an old tab to erase the new listing', async () => {
  const original = listing('A-04');
  await seller.saveUnitListing(original);
  const old = await mine(second, original.id);
  await seller.removeListing(propertyId, original.id, await mine(seller, original.id));
  const replacement = listing('A-04', 350000);
  await seller.saveUnitListing(replacement);
  await assert.rejects(second.removeListing(propertyId, original.id, old), second.ListingVersionConflict);
  await assert.rejects(second.saveUnitListing(original, old), second.ListingVersionConflict);
  assert.deepEqual((await forReview(original.id)).offers, replacement.offers);
});

it('concurrent initial submissions cannot overwrite each other', async () => {
  const inputs = [listing('A-05', 310000), listing('A-05', 320000)];
  const results = await Promise.allSettled([
    seller.saveUnitListing(inputs[0]),
    second.saveUnitListing(inputs[1]),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  const winner = results.findIndex((result) => result.status === 'fulfilled');
  assert.deepEqual((await forReview(inputs[0].id)).offers, inputs[winner].offers);
});

it('rejects changed identity and missing version even when the record is still pending', async () => {
  const first = listing('A-06');
  await seller.saveUnitListing(first);
  const current = await mine(seller, first.id);
  await assert.rejects(
    seller.saveUnitListing({ ...first, buildingId: 'another_building' }, current),
    seller.ListingIdentityConflict,
  );
  await assert.rejects(
    seller.saveUnitListing(listing('A-06', 210000), { ...current, updatedAt: undefined }),
    seller.ListingVersionConflict,
  );
  const saved = await forReview(first.id);
  assert.deepEqual(saved.offers, first.offers);
  assert.equal(saved.buildingId, undefined);
});

it('a rejection invalidates a simultaneous approval and the public listing stays hidden', async () => {
  const first = listing('A-07');
  await seller.saveUnitListing(first);
  const snapshot = await forReview(first.id);
  await operator.moderateListing(propertyId, first.id, 'rejected', snapshot);
  await assert.rejects(
    operator.moderateListing(propertyId, first.id, 'approved', snapshot),
    operator.ListingVersionConflict,
  );
  assert.equal((await mine(seller, first.id)).approvalStatus, 'rejected');
  assert.equal(await published(first.id), undefined);
});

it('the same apartment number can be listed in two buildings independently', async () => {
  const a = listing('101', 200000, 'A');
  const b = listing('101', 250000, 'B');
  assert.notEqual(a.id, b.id);
  await seller.saveUnitListing(a);
  await seller.saveUnitListing(b);
  assert.equal((await forReview(a.id)).buildingId, 'A');
  assert.equal((await forReview(b.id)).buildingId, 'B');
});
