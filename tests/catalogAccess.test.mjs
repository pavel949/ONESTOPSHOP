import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, writeBatch, getDoc, collection, getDocs } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

let env, guest, owner, admin;
const categories = {
  properties: 'fetchPropertyComplexes',
  catalogOfferings: 'fetchCatalogOfferings',
  stays: 'fetchStays',
  charters: 'fetchCharters',
  investmentProperties: 'fetchInvestmentProperties',
  serviceProviders: 'fetchServiceProviders',
};
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || '', /^127\.0\.0\.1:\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-catalog-access',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  const { outputFiles } = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: `
    export * from './src/services/paymentPolicy';
    export {fetchPropertyComplexes,fetchCatalogOfferings,fetchCatalogVerticals,fetchPropertyUnits,fetchReviews,fetchPromotions,fetchDestinations,fetchStays,fetchServiceProviders,fetchInvestmentProperties,fetchCharters,offlinePayment,createServiceProviderListing,createCatalogOffering,fetchPlatformRegistries,moderateListing} from './src/services/firestoreService';
    export {bind} from './src/firebase';
  `,
    },
    platform: 'node',
    format: 'esm',
    write: false,
    bundle: true,
    plugins: [
      {
        name: 'local-sdk',
        setup(builder) {
          builder.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: import.meta.resolve('firebase/firestore'),
            external: true,
          }));
          builder.onLoad({ filter: /\/src\/firebase(Errors)?\.ts$/ }, () => ({
            contents: `
      export let db,auth;
      export function bind(store,uid){db=store;auth={currentUser:uid?{uid}:null}}
      export const OperationType={LIST:'list'};
      export function handleFirestoreError(e){throw e}
      export function isBootstrappedAdmin(){return false}
    `,
          }));
        },
      },
    ],
  });
  async function role(uid) {
    const store = (
      uid
        ? env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' })
        : env.unauthenticatedContext()
    ).firestore();
    const api = await import(
      'data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64') + '#' + uid
    );
    api.bind(store, uid);
    return { ...api, store };
  }
  [guest, owner, admin] = await Promise.all([role(), role('owner'), role('operator')]);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins/operator'), { active: true });
    for (let i = 0; i < 201; i++) batch.set(doc(db, 'destinations/d' + i), { id: 'd' + i });
    for (const source of ['mobility', 'catalogOfferings', 'properties']) {
      const group = source === 'mobility' ? 'mobility' : 'services';
      batch.set(doc(db, 'catalogVerticals/' + source), { group, isActive: true,subcategories:['Demo'] });
      batch.set(doc(db, (source === 'mobility' ? 'catalogOfferings' : source) + '/' + source), {
        id: source,
        ownerId: 'owner',
        approvalStatus: 'approved',
        verticalId: source,
        dealModes: ['rent_long'],
      });
    }
    await batch.commit();
    for (const path of ['properties/properties/unitTypes', 'promotions', 'reviews']) {
      const batch = writeBatch(db);
      for (let i = 0; i < 202; i++)
        batch.set(doc(db, path + '/d' + i), { id: 'd' + i, isActive: i !== 0, priority: i });
      await batch.commit();
    }
    const setup = writeBatch(db);
    setup.set(doc(db, 'catalogVerticals/inactive'), { id: 'inactive', isActive: false });
    await setup.commit();
    for (const col of Object.keys(categories)) {
      const seed = writeBatch(db);
      for (let i = 0; i < 203; i++) {
        const id = i === 0 ? col : 'row' + i;
        seed.set(doc(db, col, id), {
          id,
          verticalId: col,
          dealModes: ['rent_long'],
          ownerId: i === 0 || i === 201 ? 'owner' : 'other',
          approvalStatus: i < 201 ? 'approved' : 'pending',
        });
      }
      await seed.commit();
    }
  });
});
after(async () => env?.cleanup());

test('all 201 destinations survive paging', async () => {
  const rows = await guest.fetchDestinations();
  assert.equal(new Set(rows.map((r) => r.id)).size, 201);
});
for (const [col, method] of Object.entries(categories)) {
  test(col + ' public, owner and administrator across page boundary', async () => {
    const ids = (rows) => rows.map((r) => r.id).sort();
    const visible = [
      col,
      ...(col === 'catalogOfferings' ? ['mobility'] : []),
      ...Array.from({ length: 200 }, (_, i) => 'row' + (i + 1)),
    ];
    assert.deepEqual(ids(await guest[method]()), [...visible].sort());
    assert.deepEqual(ids(await owner[method]('owner')), [...visible, 'row201'].sort());
    assert.deepEqual(ids(await admin[method]('operator', true)), [...visible, 'row201', 'row202'].sort());
  });
}
test('offline rails only', () => {
  for (const method of ['bank_wire', 'manager_invoice']) assert.equal(guest.offlinePayment(method), true);
  for (const method of ['card', 'promptpay', undefined]) assert.equal(guest.offlinePayment(method), false);
});
for (const source of [
  'serviceProviders',
  'catalogOfferings',
  'properties',
  'stays',
  'charters',
  'mobility',
]) {
  test(source + ' recipient switch, stale edit, override and audit journal', async () => {
    const initial = admin.readMode(undefined, undefined, source);
    const item = { id: source, ownerId: 'owner' };
    await assert.rejects(owner.updatePaymentPolicy(owner.store, source, 'supplier', initial), {
      code: 'permission-denied',
    });
    await admin.updatePaymentPolicy(admin.store, source, 'supplier', initial);
    await assert.rejects(
      admin.updatePaymentPolicy(admin.store, source, 'platform', initial),
      /Policy changed/,
    );
    await admin.updatePaymentPolicy(admin.store, source, 'platform', 'inherit', item);
    const ref = admin.policyRef(admin.store, source, item);
    assert.equal((await getDoc(guest.policyRef(guest.store, source))).get('recipient'), 'supplier');
    assert.equal((await getDoc(ref)).get('recipient'), 'platform');
    await admin.updatePaymentPolicy(admin.store, source, 'inherit', 'platform', item);
    const logs = await getDocs(collection(ref, 'changes'));
    assert.equal(logs.size, 2);
    assert.ok(logs.docs.every((row) => row.get('by') === 'operator'));
    assert.equal((await getDoc(ref)).get('recipient'), 'inherit');
  });
}
test('all unit types in an approved complex', async () => {
  assert.equal(new Set((await guest.fetchPropertyUnits('properties')).map((r) => r.id)).size, 202);
});
test('promotion priority applies across pages and inactive offers stay private', async () => {
  const rows = await guest.fetchPromotions();
  assert.equal(rows.length, 201);
  assert.equal(rows[0].id, 'd201');
  assert.ok(rows.every((row) => row.isActive));
  assert.equal((await admin.fetchPromotions(true)).length, 202);
});
test('public reviews span pages', async () => {
  assert.equal(new Set((await guest.fetchReviews()).map((row) => row.id)).size, 202);
});
test('inactive vertical visible only to admin', async () => {
  assert.equal((await guest.fetchCatalogVerticals()).length, 3);
  assert.equal((await admin.fetchCatalogVerticals(true)).length, 4);
});

test('OSS-01: persisted samples are hidden, publication 0/0/1/0, stale cache rejected and reconnect recovers', async () => {
  const {disableNetwork, enableNetwork} = await import('firebase/firestore');
  const id='stay_1_real_'+crypto.randomUUID();
  const visible = async () => (await guest.fetchStays()).filter(row=>row.id===id || row.id==='stay_1');
  async function publish(status) {
    await env.withSecurityRulesDisabled(async ctx=>{
      const store=ctx.firestore();
      const batch=writeBatch(store);
      batch.set(doc(store,'stays/stay_1'), {id:'stay_1',ownerId:'owner',approvalStatus:'approved'});
      if (status) batch.set(doc(store,'stays',id), {id,ownerId:'owner',approvalStatus:status});
      await batch.commit();
    });
  }
  await publish(null);
  assert.deepEqual(await visible(), []);
  await publish('pending');
  assert.deepEqual(await visible(), []);
  await publish('approved');
  assert.deepEqual((await visible()).map(row=>row.id), [id]);
  await disableNetwork(guest.store);
  try {
    await publish('pending');
    await assert.rejects(visible, /offline|unavailable/i);
  } finally { await enableNetwork(guest.store); }
  assert.deepEqual(await visible(), []);
});

test('concurrent submissions keep separate IDs and moderation uses the reviewed version', async () => {
  const input = {
    destinationId: 'phuket', verticalId: 'catalogOfferings', subcategory: 'Demo',
    title: 'Local service', area: 'Rawai', pricingUnit: 'per_visit', priceAmount: 75.5,
    durationLabel: '1 hour', capacity: 2, highlights: [], customAttributes: {},
    managedByInHouseTeam: false, description: 'A service for the emulator.',
  };
  await assert.rejects(owner.createCatalogOffering({ ...input, priceAmount: 0 }, 'owner', false), /invalid-price/);
  await assert.rejects(owner.createCatalogOffering({ ...input, verticalId: 'inactive' }, 'owner', false));
  await assert.rejects(owner.createCatalogOffering({...input,subcategory:'Removed'}, 'owner', false),/inactive-category/);
  const ids = await Promise.all(Array.from({ length: 2 }, () => owner.createCatalogOffering(input, 'owner', false)));
  assert.equal(new Set(ids).size, 2);
  const ref = doc(admin.store, 'catalogOfferings', ids[0]);
  const reviewed = (await getDoc(ref)).data();
  assert.equal(reviewed.priceAmount, 75.5);
  assert.equal(reviewed.capacity, 2);
  assert.equal(reviewed.approvalStatus, 'pending');
  await admin.moderateListing('catalogOfferings', ids[0], 'approved', reviewed);
  await assert.rejects(admin.moderateListing('catalogOfferings', ids[0], 'rejected', reviewed), /stale-publication/);
  assert.equal((await getDoc(doc(guest.store, ref.path))).get('priceAmount'), 75.5);
});

test('direct service creation and real registry source respect an empty list and unsupported IDs', async()=>{
  const set=async(serviceCategories)=>env.withSecurityRulesDisabled(async ctx=>{
    const batch=writeBatch(ctx.firestore());
    batch.set(doc(ctx.firestore(),'platformRegistries/taxonomies'),{payload:{serviceCategories}});
    await batch.commit();
  });
  const provider={destinationId:'phuket',name:'Canonical driver',category:'driver',description:'Verified service',priceAmount:50,priceRate:'$50 / Hour'};
  assert.equal((await guest.fetchPlatformRegistries()).serviceCategoriesSource,'missing');
  await set([]);
  await env.withSecurityRulesDisabled(async ctx=>{const batch=writeBatch(ctx.firestore());batch.set(doc(ctx.firestore(),'platformRegistries/currencies'),{items:[]});await batch.commit();});
  const state=await guest.fetchPlatformRegistries();
  assert.equal(state.currenciesSource,'stored');
  assert.deepEqual(state.currencies,[]);
  assert.equal(state.serviceCategoriesSource,'stored');
  assert.deepEqual(state.taxonomies.serviceCategories,[]);
  await assert.rejects(owner.createServiceProviderListing(provider,'owner',false),/inactive-service-category/);
  await set([{id:'driver',labelEn:'Driver renamed',labelRu:'Водитель'},{id:'wellness',labelEn:'Unsupported',labelRu:'Недоступно'}]);
  await assert.rejects(owner.createServiceProviderListing({...provider,category:'wellness'},'owner',false),/inactive-service-category/);
  const id=await owner.createServiceProviderListing(provider,'owner',false);
  assert.equal((await getDoc(doc(owner.store,'serviceProviders',id))).get('category'),'driver');
});
