import assert from 'node:assert/strict';
import { after, before, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { buildListingBody, type ListingBody } from '../src/domain/unitListing';
import type { BulkWriteResult } from '../src/services/propertyStructure';

type Api = typeof import('../src/services/unitListings') &
  typeof import('../src/services/propertyStructure') & typeof import('../src/services/unitImport') & {
    bindDb(store: Firestore, uid?: string): void;
    pauseNextWrite(wait: () => Promise<void>): void;
  };
const propertyId = 'property_' + randomUUID();
const sellerId = 'seller_' + randomUUID();
const operatorId = 'operator_' + randomUUID();
let env: RulesTestEnvironment;
let other: Api, seller: Api, second: Api, operator: Api, visitor: Api;
let context: (uid?: string) => Promise<Api>;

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
      export { writeBulkUnits, fetchPropertyStructure } from './src/services/propertyStructure';
      export { applyUnitImport } from './src/services/unitImport';
      export { bindDb } from './src/firebase';
      export { pauseNextWrite } from 'firebase/firestore';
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
          const sdk = import.meta.resolve('firebase/firestore');
          builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: 'test-firestore', namespace: 'test-transport',
          }));
          builder.onResolve({ filter: /^real-firestore$/ }, () => ({
            path: sdk, external: true,
          }));
          builder.onLoad({ filter: /^test-firestore$/, namespace: 'test-transport' }, () => ({
            contents: `
            export * from 'real-firestore';
            import { runTransaction as transaction, writeBatch as batch } from 'real-firestore';
            let pause;
            export function pauseNextWrite(wait) { pause = wait; }
            async function beforeWrite() {
              const wait = pause;
              pause = undefined;
              await wait?.();
            }
            export async function runTransaction(...args) {
              await beforeWrite();
              return transaction(...args);
            }
            export function writeBatch(...args) {
              const writer = batch(...args);
              const commit = writer.commit.bind(writer);
              writer.commit = async () => {
                await beforeWrite();
                return commit();
              };
              return writer;
            }
            `,
          }));
          builder.onLoad({ filter: /[/\\]src[/\\]firebase(Errors)?\.ts$/ }, () => ({
            contents: `
        export let db;
        export function bindDb(v,uid){db=v;auth.currentUser=uid?{uid}:null}
        export const auth={currentUser:null}, OperationType={LIST:'list',WRITE:'write',UPDATE:'update',DELETE:'delete'};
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
  context = async (uid?: string) => {
    const module: Api = await import(moduleUrl + '#' + randomUUID());
    const client = uid
      ? env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' })
      : env.unauthenticatedContext();
    module.bindDb(client.firestore() as unknown as Firestore,uid);
    return module;
  };
  [other, seller, second, operator, visitor] = await Promise.all([
    context("secondAgent"),
    context(sellerId),
    context(sellerId),
    context(operatorId),
    context(),
  ]);
});
after(async () => {
  await env?.cleanup();
});

function listing(code: string, price = 200000, buildingId?: string, uid = sellerId): ListingBody {
  const result = buildListingBody({
    propertyId,
    uid,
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

it('two agents share one permanent unit across approvals and offer removal', async () => {
  const a = listing('X 401', 200000);
  const b = listing('x401', 210000, undefined, 'secondAgent');
  await Promise.all([seller.saveUnitListing(a), other.saveUnitListing(b)]);
  const [first, second] = await Promise.all([forReview(a.id), forReview(b.id)]);
  await Promise.all([operator.moderateListing(propertyId,a.id,'approved',first),
    operator.moderateListing(propertyId,b.id,'approved',second)]);
  const row = await published(a.id);
  assert.ok(row?.physicalUnitId);
  assert.equal(row.physicalUnitId, (await published(b.id))?.physicalUnitId);
  await seller.removeListing(propertyId,a.id,await mine(seller,a.id));
  assert.equal(row.physicalUnitId,(await published(b.id))?.physicalUnitId);
  await env.withSecurityRulesDisabled(async ctx=>{
    const snapshot = await ctx.firestore().doc('properties/'+propertyId+'/units/'+row.physicalUnitId).get();
    assert.equal(snapshot.get('ownerId'),operatorId);
    assert.deepEqual(snapshot.get('offers'),[]);
  });
});

import { fetchProjectLinks, linkProject, confirmHandover } from '../src/services/projectLinks';
import { unitSuggestions } from '../src/domain/unitRegistry';
it('guide links are one-to-one, handover requires private admin evidence', async () => {
  const uid='admin_'+randomUUID();
  const guide='guide_'+randomUUID();
  const pid='p_'+randomUUID();
  const admin=env.authenticatedContext(uid,{email_verified:true,email:uid+'@example.test'}).firestore() as unknown as Firestore;
  const outsider=env.authenticatedContext(sellerId,{email_verified:true,email:'seller@example.test'}).firestore() as unknown as Firestore;
  const guest=env.unauthenticatedContext().firestore() as unknown as Firestore;
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    await db.doc('admins/'+uid).set({active:true});
    await db.doc('destinationReferences/'+guide).set({section:'homes',destinationId:'phuket'});
    await db.doc('destinationReferences/'+guide+'2').set({section:'homes',destinationId:'phuket'});
    await db.doc('properties/'+pid).set({approvalStatus:'approved',destinationId:'phuket'});
  });
  await assert.rejects(linkProject(outsider,guide,pid));
  await linkProject(admin,guide,pid);
  await assert.rejects(linkProject(admin,guide+'2',pid));
  assert.equal((await fetchProjectLinks(guest))[guide].completed,false);
  await assert.rejects(updateDoc(doc(admin,'projectLinks',guide),{completed:true}));
  await assert.rejects(confirmHandover(outsider,guide,sellerId,'invalid evidence'));
  await confirmHandover(admin,guide,uid,'Synthetic handover receipt');
  assert.equal((await fetchProjectLinks(guest))[guide].completed,true);
  await assert.rejects(getDoc(doc(guest,'projectHandovers',guide)));
  await assert.rejects(confirmHandover(admin,guide,uid,'Synthetic handover duplicate'));
  await setDoc(doc(admin,'privateServiceSources',guide),{id:guide,name:'Synthetic',source:'https://example.test',reviewedOn:'test',contact:'private'});
  await assert.rejects(getDoc(doc(outsider,'privateServiceSources',guide)));
  await assert.rejects(getDoc(doc(guest,'privateServiceSources',guide)));
});
it('unit suggestions use project, building and normalized apartment numbers',()=>{
  const fixtures=[listing('a-1',100,'B'),listing('A-1',100,'C'),listing('A-10',100,'B')];
  assert.deepEqual(unitSuggestions(fixtures,{unitCode:' A-1',buildingId:'B',propertyId}).map(u=>u.unitCode),['a-1','A-10']);
  assert.equal(unitSuggestions(fixtures,{unitCode:'a',propertyId:'other'}).length,0);
});

it('an imported directory creates a registry with real buildings and no available inventory',async()=>{
  const uid='admin_'+randomUUID();
  const id='guide_'+randomUUID();
  const db=env.authenticatedContext(uid,{email_verified:true,email:uid+'@example.test'}).firestore() as unknown as Firestore;
  await env.withSecurityRulesDisabled(async ctx=>{
    await ctx.firestore().doc('admins/'+uid).set({active:true});
    await ctx.firestore().doc('destinationReferences/'+id).set({
      section:'homes',destinationId:'phuket',title:'Example estate',area:'Synthetic',address:'Synthetic address',
      developerId:'builder_1',developerOrBrand:'Synthetic builder',propertyClass:'villa', description:'Sample estate',
      amenities:[],galleryImages:['/example.webp'],image:'/example.webp',projectSpecs:{totalUnits:100},
      residentialBuildings:[{label:'Block A',floors:3},{label:'Block B',floors:4}],
    });
  });
  const create={assetOrigin:'https://example.test',ownerId:uid,ownershipType:'leasehold',dealMode:'buy_new'} as const;
  await linkProject(db,id,id,create);
  const project=await getDoc(doc(db,'properties',id));
  assert.equal(project.get('propertyClass'),'villa');
  assert.equal(project.get('developerId'),'builder_1');
  assert.deepEqual(project.get('unitSummaries'),[]);
  assert.equal(project.get('minSalePrice'),0);
  assert.equal((await getDoc(doc(db,'properties',id,'buildings','building_2'))).get('name'),'Block B');
  await assert.rejects(linkProject(db,id,id,create));
});


import { diffUnits, prepareImportRows, parseDelimited } from '../src/domain/unitImport';
// Stop each real SDK client after it has read the current inventory, but
// before it can write. Choose both commit orders without racing unrelated
// gRPC Listen streams (firebase-tools#8654) or retrying failed assertions.
function deferred() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

function stageWrite<T>(client: Api, write: () => Promise<T>) {
  const ready = deferred();
  const gate = deferred();
  void gate.promise.catch(() => {});
  client.pauseNextWrite(() => {
    ready.resolve();
    return gate.promise;
  });
  const result = write();
  return {
    ready: Promise.race([ready.promise, result.then(() => {
      throw new Error('Expected the operation to reach a write');
    })]),
    result,
    resume: () => gate.resolve(),
    cancel: () => gate.reject(new Error('Test ended before the write was released')),
  };
}

it('a concurrent bulk import and moderation cannot register the same unit twice', async () => {
  for (const [code, first] of [[505, 'approval'], [506, 'import']] as const) {
    const moderator = await context(operatorId);
    const bulkClient = await context(operatorId);
    const entry = listing('Q ' + code);
    await seller.saveUnitListing(entry);
    const submission = await forReview(entry.id);
    const draft = { id: 'u_import_' + code, unitCode: 'q' + code, floor: 5, name: 'Q ' + code,
      bedrooms: 1, bathrooms: 1, areaSqm: 42, offers: [] };
    const approval = stageWrite(moderator, () => moderator.moderateListing(propertyId, entry.id, 'approved', submission));
    let bulk: ReturnType<typeof stageWrite<BulkWriteResult>> | undefined;
    try {
      await approval.ready;
      bulk = stageWrite(bulkClient, () => bulkClient.writeBulkUnits(propertyId, operatorId, [draft]));
      await bulk.ready;
      if (first === 'approval') {
        approval.resume();
        await approval.result;
        bulk.resume();
        await assert.rejects(bulk.result, { code: 'permission-denied' });
      } else {
        bulk.resume();
        assert.deepEqual(await bulk.result, { created: 1, skipped: 0 });
        approval.resume();
        await approval.result;
      }
    } finally {
      // Never allow a paused operation to perform a write after a failed check.
      // All successful paths have already opened both gates.
      approval.cancel();
      bulk?.cancel();
      await Promise.allSettled([approval.result, bulk?.result]);
    }
    const matches = (await moderator.fetchPropertyStructure(propertyId)).units
      .filter(u => u.unitCode === 'Q ' + code || u.unitCode === 'q' + code);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].id === draft.id, first === 'import');
    assert.equal((await published(entry.id))?.physicalUnitId, matches[0].id);
    assert.deepEqual(await bulkClient.writeBulkUnits(propertyId, operatorId, [draft]), { created: 0, skipped: 1 });
  }
});

it('a CSV prepared before approval cannot duplicate inventory or commit a false receipt',async()=>{
  const entry=listing('W 601');
  const {rows}=prepareImportRows(parseDelimited('w601,available,120000'),{code:0,status:1,price:2});
  const diff=diffUnits(rows,{existing:[],heldUnitIds:new Set(),allowNew:true,updateDetails:false});
  assert.equal(diff.counts.new,1);
  await seller.saveUnitListing(entry);
  await operator.moderateListing(propertyId,entry.id,'approved',await forReview(entry.id));
  await assert.rejects(operator.applyUnitImport({propertyId,ownerId:operatorId,sourceLabel:'test',diff,
    confirmedUnitIds:[],existing:[],skipPriceJumps:true}),{code:'permission-denied'});
  await env.withSecurityRulesDisabled(async ctx=>{
    const ref=ctx.firestore().doc('properties/'+propertyId);
    assert.equal((await ref.collection('imports').get()).size,0);
    assert.equal((await ref.collection('units').where('unitCode','==','w601').get()).size,0);
  });
});
