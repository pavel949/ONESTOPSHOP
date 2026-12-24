import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { getDocFromServer, getDocs, doc, collection, setDoc, deleteDoc, updateDoc, writeBatch, serverTimestamp } from 'firebase/firestore';

// Real client functions, different SDK contexts, local rules. No Firebase project config.
const tag = randomUUID().slice(0, 8);
const adminId = 'admin_' + tag,
  userId = 'user_' + tag;
const destinationId = 'zone_' + tag;
const profile = { name: 'Tester', email: 'client@example.test' };
const listing = { destinationId, title: 'Example', area: 'Beach', description: 'Example listing' };
let env, admin, user, guest, preview, db;

async function bundle(enable) {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: [
        "export * from './src/services/firestoreService'",
        "export {readWorkspaceScope} from './src/services/workspaceScope'",
        "export {reviewRevision} from './src/domain/partnerQueue'",
        "export {purgeDemoCatalog} from './src/services/demoPurge'",
        "export {seedDocumentPaths} from './src/data/seedPaths'",
        "export {bind} from './src/firebase'",
      ].join(';\n'),
    },
    define: { 'import.meta.env': JSON.stringify({ DEV: enable, VITE_CATALOG_PREVIEW: String(enable) }) },
    bundle: true,
    format: 'esm',
    platform: 'node',
    write: false,
    plugins: [
      {
        name: 'local-only',
        setup(b) {
          b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({
            path: import.meta.resolve('firebase/firestore'),
            external: true,
          }));
          b.onLoad({ filter: /[/\\]src[/\\]firebase(Errors)?\.ts$/ }, () => ({
            contents:
              'export let db; export function bind(v){db=v}; export const auth=null, OperationType={}; export function handleFirestoreError(e){throw e}; export function isBootstrappedAdmin(){return false}',
          }));
        },
      },
    ],
  });
  return (
    'data:text/javascript;base64,' +
    Buffer.from(result.outputFiles[0].text + '\n//# sourceURL=admin51.mjs').toString('base64')
  );
}

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await setDoc(doc(store, 'admins', adminId), { active: true });
    await setDoc(doc(store, 'bookings', tag), { userId, stayId: tag, status: 'completed' });
    await setDoc(doc(store, 'crmLeads', 'lead_' + userId), {
      ...profile,
      id: 'lead_' + userId,
      userId,
      destinationId,
      nationality: '',
      role: 'tourist',
      lifecycleStage: 'new_tourist',
      segmentTag: '',
      pipelineStage: 'lead',
      tasksCount: 0,
      dealSize: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
  const url = await bundle(false);
  const client = async (uid, source = url) => {
    const api = await import(source + '#' + uid);
    const ctx = uid
      ? env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' })
      : env.unauthenticatedContext();
    const store = ctx.firestore();
    api.bind(store);
    if (uid === adminId && source === url) db = store;
    return api;
  };
  admin = await client(adminId);
  user = await client(userId);
  guest = await client('');
  preview = await client(adminId, await bundle(true));
});
after(async () => {
  await env?.cleanup();
});
const read = async (...path) => (await getDocFromServer(doc(db, ...path))).data();
const denied = (p) => assert.rejects(p, { code: 'permission-denied' });

test('workspace loads fresh, role-isolated listing results through the real SDK and rules', async () => {
  const ids = ['scope_public_'+tag, 'scope_member_'+tag, 'scope_private_'+tag];
  await env.withSecurityRulesDisabled(async ctx => {
    const store = ctx.firestore();
    for (const [i,id] of ids.entries()) await setDoc(doc(store,'stays',id), {
      ...listing, id, ownerId: i===1 ? userId : adminId, approvalStatus: i===0 ? 'approved' : 'pending',
      type:'villa', pricePerNight:100,
    });
  });
  const scopeIds = result => result.stays.map(row=>row.id).filter(id=>ids.includes(id)).sort();
  const member = () => user.readWorkspaceScope(userId,Promise.resolve({isAdmin:false}),()=>true);
  const publicScope = () => guest.readWorkspaceScope(undefined,Promise.resolve(null),()=>true);
  const privileged = await admin.readWorkspaceScope(adminId,Promise.resolve({isAdmin:true}),()=>true);
  assert.deepEqual(scopeIds(privileged),[...ids].sort());
  assert.deepEqual(scopeIds(await member()),[ids[0],ids[1]].sort());
  assert.deepEqual(scopeIds(await publicScope()),[ids[0]]);
  await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(),'stays',ids[0]),{pricePerNight:130}));
  assert.equal((await publicScope()).stays.find(row=>row.id===ids[0]).pricePerNight,130);
  // Even if a caller incorrectly claims an admin grant, actual rules deny all-records queries.
  await assert.rejects(user.readWorkspaceScope(userId,Promise.resolve({isAdmin:true}),()=>true));
  await env.withSecurityRulesDisabled(async ctx => {
    for(const id of ids) await deleteDoc(doc(ctx.firestore(),'stays',id));
  });
});

test('54,55 disabled outside preview', async () => {
  const old = await guest.checkCatalogSeeded();
  await assert.rejects(admin.seedProductionCatalog(adminId), /disabled/);
  assert.equal(await guest.checkCatalogSeeded(), old);
});

test('54,55 preview seed and read flag', async () => {
  await preview.seedProductionCatalog(adminId);
  assert.equal(await guest.checkCatalogSeeded(), true);
});

test('52 purge twice, preserve manually created listing', async () => {
  const id = await admin.createStayListing({ ...listing, type: 'villa', pricePerNight: 100 }, adminId, true);
  const paths = preview.seedDocumentPaths();
  assert.ok(paths.length > 0);
  const sample = paths.find((p) => p[0] === 'stays');
  assert.ok(await read(...sample));
  const child = paths.find((p) => p[2] === 'unitTypes');
  assert.ok(await read(...child));
  await denied(user.purgeDemoCatalog());
  assert.ok(await read(...sample), 'unauthorized purge leaves demo intact');
  // Simulate an interrupted cleanup: one child has already been removed.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await deleteDoc(doc(ctx.firestore(), ...child));
  });
  assert.equal(await admin.purgeDemoCatalog(), paths.length);
  assert.equal(await read(...sample), undefined);
  await env.withSecurityRulesDisabled(async (ctx) => {
    assert.equal((await getDocFromServer(doc(ctx.firestore(), ...child))).exists(), false);
  });
  assert.equal(await admin.purgeDemoCatalog(), paths.length);
  await denied(user.purgeDemoCatalog()); // Empty catalog must still require admin.
  await env.withSecurityRulesDisabled(async (ctx) => {
    for (const path of paths) {
      assert.equal((await getDocFromServer(doc(ctx.firestore(), ...path))).exists(), false, path.join('/'));
    }
  });
  assert.ok(await read('stays', id));
  assert.ok(await read('bookings', tag), 'real booking is preserved');
});

test('71,72,76 investment enquiry updates CRM, reservation updates both documents', async () => {
  const id = await admin.createInvestmentPropertyListing({ ...listing, purchasePrice: 80000 }, adminId, true);
  const property = await read('investmentProperties', id);
  assert.equal(property.purchasePrice, 80000);
  const request = {
    property,
    customBudget: 78000,
    occupancyProjection: 80,
    adrProjection: 100,
    projectedNetYield: 6,
    userId,
    profile,
  };
  await user.createInvestmentInquiry(request);
  const inquiry = (await getDocs(collection(db, 'investmentInquiries'))).docs.find(
    (d) => d.data().propertyId === id,
  );
  assert.equal(inquiry.data().status, 'new');
  assert.equal((await read('crmLeads', 'lead_' + userId)).dealSize, 78000);
  await denied(user.updateInvestmentInquiryStatus(inquiry.id, 'reserved', id));
  assert.equal((await read('investmentProperties', id)).status, 'available');
  await admin.updateInvestmentInquiryStatus(inquiry.id, 'reserved', id);
  assert.equal((await read('investmentProperties', id)).status, 'reserved');
  assert.equal((await read('investmentInquiries', inquiry.id)).status, 'reserved');
});

test('76 zero investment indicators remain zero', async () => {
  const id = await admin.createInvestmentPropertyListing(
    {
      ...listing,
      purchasePrice: 45000,
      projectedYield: 0,
      occupancyRate: 0,
      adr: 0,
      annualRevenue: 0,
      maintenanceCost: 0,
    },
    adminId,
    true,
  );
  const item = await read('investmentProperties', id);
  for (const key of ['projectedYield', 'occupancyRate', 'adr', 'annualRevenue', 'maintenanceCost'])
    assert.equal(item[key], 0, key);
});

test('73,74,93 stay OTA and deletion', async () => {
  const id = await admin.createStayListing({ ...listing, type: 'villa', pricePerNight: 90 }, adminId, true);
  const otaSync = { airbnb: false, expedia: true, booking: true };
  await admin.updateStayOtaSync(id, otaSync);
  assert.deepEqual((await read('stays', id)).otaSync, otaSync);
  await denied(user.deleteListing('stays', id));
  await admin.deleteListing('stays', id);
  assert.equal(await read('stays', id), undefined);
});

test('75,128 service publication and translation', async () => {
  const id = await admin.createServiceProviderListing(
    { ...listing, name: 'Test driver', category: 'driver', priceAmount: 25 },
    adminId,
    true,
  );
  await denied(user.saveCatalogTranslation('serviceProviders', id, { nameRu: 'Тест' }));
  await admin.saveCatalogTranslation('serviceProviders', id, { nameRu: ' Тест ' });
  const p = await read('serviceProviders', id);
  assert.equal(p.nameRu, 'Тест');
  assert.equal(p.priceAmount, 25);
  assert.equal(p.rating, 0);
});

test('77 charter awaiting moderation', async () => {
  const id = await user.createCharterListing(
    { ...listing, category: 'car', capacity: 4, pricePerDay: 35, pricePerWeek: 170, specs: 'EV' },
    userId,
    false,
  );
  const row = await read('charters', id);
  assert.equal(row.approvalStatus, 'pending');
  assert.equal(row.capacity, 4);
  await denied(user.createCharterListing(
    { ...listing, category: 'car', capacity: 0, pricePerDay: 35, pricePerWeek: 170, specs: 'EV' },
    userId,
    false,
  ));
});

test('92 destination admin write only', async () => {
  const config = {
    id: destinationId,
    name: 'Test',
    country: 'Testland',
    currencyCode: 'EUR',
    currencySymbol: '€',
  };
  await denied(user.saveDestinationPreset(config));
  await admin.saveDestinationPreset(config);
  assert.equal((await read('destinations', destinationId)).currencyCode, 'EUR');
  const policy = {version:1, visaSource:'', str:{status:'review',minimumNights:null,source:'',requirements:''},
    payments:{localCurrency:'EUR',presentment:['EUR','USD'],settlement:'USD'}};
  await denied(user.saveDestinationPreset({...config, policy}));
  await admin.saveDestinationPreset({...config, policy});
  assert.deepEqual((await read('destinations', destinationId)).policy, policy);
  const stored = await read("destinations", destinationId);
  await denied(setDoc(doc(db,"destinations",destinationId),{...stored,updatedAt:serverTimestamp(),
    policy:{...policy,payments:{...policy.payments,settlement:"EUR"}}}));
});

test('96,97 property create and edit', async () => {
  const complex = {
    ...listing,
    galleryImages: ['https://example.test/condo.webp'],
    propertyClass: 'condo',
    dealModes: ['rent_long'],
    ownershipType: 'freehold',
    minPricePerMonth: 800,
  };
  const propertyId = await admin.createPropertyComplex({ complex, userId: adminId, isAdmin: true });
  assert.equal((await read('properties', propertyId)).title, listing.title);
  await admin.updatePropertyComplex({
    propertyId,
    userId: adminId,
    isAdmin: true,
    patch: { title: 'Edited' },
  });
  assert.equal((await read('properties', propertyId)).title, 'Edited');
});

test('101,103 create vertical and pending offering', async () => {
  const v = {
    id: tag,
    slug: tag,
    title: 'Aquatic',
    group: 'experiences',
    isActive: true,
    commissionRate: 0.15,
  };
  await admin.upsertCatalogVertical(v);
  const id = await user.createCatalogOffering(
    { ...listing, verticalId: tag, priceAmount: 25, pricingUnit: 'per_trip' },
    userId,
    false,
  );
  const row = await read('catalogOfferings', id);
  assert.equal(row.verticalId, tag);
  assert.equal(row.approvalStatus, 'pending');
  const current = await read('catalogVerticals', tag);
  await assert.rejects(admin.upsertCatalogVertical({ ...v, commissionRate: 0 }), /Catalog changed/);
  await admin.upsertCatalogVertical({ ...current, commissionRate: 0, sortOrder: 0 });
  await assert.rejects(admin.upsertCatalogVertical({ ...current, commissionRate: 0.2 }), /Catalog changed/);
  const saved = await read('catalogVerticals', tag);
  assert.equal(saved.commissionRate, 0);
  assert.equal(saved.sortOrder, 0);
});

test('administrator may save a service and experience for review before separate publication', async () => {
  const service = await admin.createServiceProviderListing(
    { ...listing, name: 'Review-only driver', category: 'driver', priceAmount: 25 }, adminId, true, true);
  const experience = await admin.createCatalogOffering(
    { ...listing, title: 'Review-only experience', verticalId: tag, priceAmount: 25, pricingUnit: 'per_trip', managedByInHouseTeam: true }, adminId, true, true);
  const provider = await read('serviceProviders', service);
  const offering = await read('catalogOfferings', experience);
  assert.equal(provider.approvalStatus, 'pending');
  assert.equal(provider.verifiedBadge, false);
  assert.equal(offering.approvalStatus, 'pending');
  assert.equal(offering.managedByInHouseTeam, true);
  assert.ok(!(await guest.fetchServiceProviders()).some(row => row.id === service));
  assert.ok(!(await guest.fetchCatalogOfferings()).some(row => row.id === experience));
  await admin.moderateListing('serviceProviders', service, 'approved', provider);
  await admin.moderateListing('catalogOfferings', experience, 'approved', offering);
  assert.equal((await read('serviceProviders', service)).verifiedBadge, true);
  assert.ok((await guest.fetchServiceProviders()).some(row => row.id === service));
  assert.ok((await guest.fetchCatalogOfferings()).some(row => row.id === experience));
});

test('115–118 persisted registries are public and writable only by admin', async () => {
  const base = await admin.fetchPlatformRegistries();
  const rates = [{ ...base.currencies[0], code: ' eur ', ratePerUsd: 0.87 }];
  const taxes = { ...base.taxonomies, projectAmenities: [' Test '] };
  const commissions = {
    ...base.commissions,
    verticalDefaults: { ...base.commissions.verticalDefaults, property_sale: 2.5 },
  };
  for (const [key, value] of [
    ['saveCanonicalCurrenciesRegistry', rates],
    ['saveCanonicalTaxonomiesRegistry', taxes],
    ['saveCanonicalCommissionsRegistry', commissions],
  ]) {
    await denied(user[key](value));
    await admin[key](value);
  }
  const saved = await guest.fetchPlatformRegistries();
  assert.equal(saved.currencies[0].code, 'EUR');
  assert.equal(saved.currencies[0].ratePerUsd, 0.87);
  assert.deepEqual(saved.taxonomies.projectAmenities, ['Test']);
  assert.equal(saved.commissions.verticalDefaults.property_sale, 2.5);
});

const promo = {
  destinationId,
  placement: 'special_deal',
  targetType: 'destination',
  targetId: destinationId,
  title: 'Sale',
  discountPct: 15,
  promoCode: 'test',
  isActive: true,
};
test('123,124 promotion create, update, delete', async () => {
  const id = await admin.upsertPromotion(promo);
  assert.equal((await read('promotions', id)).promoCode, 'TEST');
  await admin.upsertPromotion({ ...promo, id, isActive: false });
  assert.equal((await read('promotions', id)).isActive, false);
  await denied(user.deletePromotion(id));
  await admin.deletePromotion(id);
  assert.equal(await read('promotions', id), undefined);
});

test('123 clear promotion discount and code', async () => {
  const id = await admin.upsertPromotion(promo);
  await admin.upsertPromotion({ ...promo, id, discountPct: 0, promoCode: '' });
  const saved = await read('promotions', id);
  assert.equal(saved.discountPct ?? 0, 0);
  assert.equal(saved.promoCode ?? '', '');
});

test('127 completed stay review, reject repeat and missing booking', async () => {
  const params = {
    userId,
    authorName: profile.name,
    targetType: 'property',
    targetId: tag,
    targetTitle: 'Test',
    destinationId,
    referenceType: 'booking',
    referenceId: tag,
    rating: 4,
    comment: 'Example',
  };
  await denied(user.createVerifiedReview({ ...params, referenceId: 'missing_' + tag }));
  const id = await user.createVerifiedReview(params);
  assert.equal((await read('reviews', id)).rating, 4);
  await denied(user.createVerifiedReview(params));
});

test('73 zero occupancy and ADR survive saving', async () => {
  const id = await admin.createStayListing(
    { ...listing, type: 'villa', pricePerNight: 100, occupancyRate: 0, adr: 0 },
    adminId,
    true,
  );
  const item = await read('stays', id);
  assert.equal(item.occupancyRate, 0);
  assert.equal(item.adr, 0);
});

test('96,97 zero stock and a studio do not turn into a one-bedroom unit in stock', async () => {
  const complex = {
    ...listing,
    galleryImages: ['https://example.test/condo.webp'],
    propertyClass: 'condo',
    dealModes: ['rent_long'],
    ownershipType: 'freehold',
    minPricePerMonth: 800,
    projectedYield: 0,
    occupancyRate: 0,
    adr: 0,
  };
  const initialUnit = {
    name: 'Studio',
    bedrooms: 0,
    bathrooms: 1,
    areaSqm: 35,
    pricePerMonth: 800,
    availableCount: 0,
  };
  const propertyId = await admin.createPropertyComplex({
    complex,
    initialUnit,
    userId: adminId,
    isAdmin: true,
  });
  const units = await getDocs(collection(db, 'properties', propertyId, 'unitTypes'));
  assert.equal(units.size, 1);
  const id = units.docs[0].id;
  async function verify() {
    const item = await read('properties', propertyId);
    const unit = await read('properties', propertyId, 'unitTypes', id);
    assert.equal(unit.availableCount, 0);
    assert.equal(unit.availabilityStatus, 'reserved');
    assert.equal(unit.bedrooms, 0);
    assert.equal(item.unitSummaries[0].availableCount, 0);
    assert.equal(item.projectedYield, 0);
    assert.equal(item.occupancyRate, 0);
    assert.equal(item.adr, 0);
  }
  await verify();
  await admin.updatePropertyComplex({
    propertyId,
    userId: adminId,
    isAdmin: true,
    patch: { projectedYield: 0, occupancyRate: 0, adr: 0 },
    units: [{ ...initialUnit, id }],
  });
  await verify();
});

test('96,97 invalid property fields are rejected even from admin', async () => {
  const complex = {
    ...listing,
    galleryImages: ['https://example.test/condo.webp'],
    propertyClass: 'condo',
    dealModes: ['rent_long'],
    ownershipType: 'freehold',
    minPricePerMonth: 800,
  };
  const propertyId = await admin.createPropertyComplex({ complex, userId: adminId, isAdmin: true });
  const ref = doc(db, 'properties', propertyId);
  const original = await read('properties', propertyId);
  for (const patch of [
    { title: 'x' },
    { title: 'x'.repeat(161) },
    { title: [] },
    { unknown: true },
    { projectedYield: '7' },
    { projectedYield: true },
    { projectedYield: null },
    { adr: 250001 },
    { rating: -1 },
    { dealModes: [] },
    { coordinates: { lat: 3 } },
    { propertyCode: 'x' },
    { developerId: '' },
    { partnerId: 'not/valid' },
    { address: null },
    { galleryImages: 'wrong type' },
    { highlights: Array(11).fill('overflow') },
    { houseRules: Array(15).fill('overflow') },
    { listingScope: 'other' },
    { calendarOwnership: 'other' },
    { otaSync: [] },
    { legal: {} },
    { legal: { rentalLicense: 'unknown', landTitle: 'other_invalid' } },
    { legal: { rentalLicense: 'unknown', condoRegistrationNo: 'a'.repeat(61) } },
    { legal: { rentalLicense: 'unknown', reviewedAt: null } },
    { legal: { rentalLicense: 'unknown', notes: 'я'.repeat(401) } },
  ]) {
    await denied(setDoc(ref, { ...original, ...patch, updatedAt: serverTimestamp() }));
  }
  await denied(
    user.updatePropertyComplex({ propertyId, userId, isAdmin: false, patch: { title: 'Denied' } }),
  );
  const { area, ...partial } = original;
  await denied(setDoc(ref, { ...partial, updatedAt: serverTimestamp() }));
  assert.equal((await read('properties', propertyId)).title, listing.title);
});

test('fleet activation binds approved cars and yachts once, keeps history and stops stale or suspended routing', async () => {
  const apply = track => user.submitPartnerApplication({
    userId, companyName:'Fixture fleet', contactName:'QA', email:profile.email, phone:'+12025550123',
    destinationId, districtsServed:[], track, calendarPreference:'platform_owned',
    portfolioSummary:'Charter fleet', unitOrServiceCount:1,
  });
  const carAccount=await apply('service_provider');
  const yachtAccount=await apply('experience_operator');
  const charter=(category,zone=destinationId) => ({
    ...listing, destinationId:zone, category, pricePerDay:100, pricePerWeek:650, capacity:4, specs:'Fixture',
  });
  const car=await admin.createCharterListing(charter('car'),adminId,true);
  const boat=await admin.createCharterListing(charter('yacht'),adminId,true);
  const remote=await admin.createCharterListing(charter('car','other'),adminId,true);
  const pending=await user.createCharterListing(charter('car'),userId,false);
  const history={status:'completed',userId,stayOwnerId:adminId,stayId:boat};
  await env.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(),'bookings',boat),history);
  });
  const item=(id,expectedOwnerId=adminId)=>({collection:'charters',id,expectedOwnerId});
  const link=async (partnerId,assignListings)=>admin.updatePartnerAccountAdmin({
    partnerId, assignListings, expectedRevision:admin.reviewRevision(await read('partnerAccounts',partnerId)),
    status:'approved', verificationTier:'verified_partner',
  });
  await assert.rejects(link(carAccount,[item(car),item(boat)]),/wrong market/);
  await assert.rejects(link(carAccount,[item(car),item(car)]),/duplicate charter/);
  await assert.rejects(link(carAccount,[item(car),item(remote)]),/stale listing/);
  await assert.rejects(link(carAccount,[item(car,userId)]),/stale listing/);
  await assert.rejects(link(carAccount,[item(pending,userId)]),/stale listing/);
  assert.equal((await read('charters',car)).partnerId,undefined);
  assert.equal((await read('partnerAccounts',carAccount)).status,'pending');
  await link(carAccount,[item(car)]);
  // Even a direct client batch cannot pair a boat with a car agreement.
  const mismatch=writeBatch(db);
  mismatch.update(doc(db,'partnerAccounts',carAccount),{updatedAt:serverTimestamp()});
  mismatch.update(doc(db,'charters',boat),{ownerId:userId,partnerId:carAccount,updatedAt:serverTimestamp()});
  await denied(mismatch.commit());
  await link(yachtAccount,[item(boat)]);
  await assert.rejects(link(yachtAccount,[item(boat,userId)]),/stale listing/);
  for(const [id,partnerId] of [[car,carAccount],[boat,yachtAccount]]){
    const row=await read('charters',id);
    assert.equal(row.partnerId,partnerId);
    assert.equal(row.ownerId,userId);
  }
  const owner=env.authenticatedContext(userId,{email_verified:true}).firestore();
  const ref=doc(owner,'charters',boat);
  await denied(deleteDoc(ref));
  await denied(updateDoc(doc(db,'charters',boat),{ownerId:adminId,updatedAt:serverTimestamp()}));
  const enquiry={
    userId:adminId,destinationId,enquiryType:'experience_enquiry',serviceId:boat,
    subjectTitle:'Charter',message:'Please check a date',clientName:'QA',clientEmail:profile.email,
  };
  await denied(admin.createCustomerEnquiry({...enquiry,targetOwnerId:adminId}));
  const id=await admin.createCustomerEnquiry({...enquiry,targetOwnerId:userId});
  assert.equal((await read('enquiries',id)).targetOwnerId,userId);
  await env.withSecurityRulesDisabled(async ctx=>{
    await updateDoc(doc(ctx.firestore(),'partnerAccounts',yachtAccount),{status:'suspended'});
  });
  await denied(admin.createCustomerEnquiry({...enquiry,targetOwnerId:userId,message:'Another date'}));
  await updateDoc(ref,{approvalStatus:'rejected',updatedAt:serverTimestamp()});
  await denied(updateDoc(ref,{category:'car',updatedAt:serverTimestamp()}));
  await denied(updateDoc(doc(db,'charters',boat),{approvalStatus:'approved',updatedAt:serverTimestamp()}));
  assert.deepEqual(await read('bookings',boat),history);
  assert.equal((await read('enquiries',id)).targetOwnerId,userId);
});

test('partner link is atomic, scoped to the destination, track and reviewed owner', async () => {
  const application = {
    userId, companyName:'Fixture', contactName:'QA', email:profile.email, phone:'+12025550123',
    destinationId, districtsServed:[], track:'service_provider', calendarPreference:'platform_owned',
    portfolioSummary:'Test service', unitOrServiceCount:1,
  };
  const [partnerId,replayed]=await Promise.all([user.submitPartnerApplication(application),user.submitPartnerApplication(application)]);
  assert.equal(replayed,partnerId);
  assert.equal(await user.submitPartnerApplication(application),partnerId);
  await assert.rejects(user.submitPartnerApplication({...application,companyName:'FIXTURE',phone:'+12025550125'}));
  const enquiry=await read('enquiries','enq_'+partnerId);
  assert.equal(enquiry.partnerId,partnerId);
  assert.equal(enquiry.enquiryType,'partner_application');
  assert.equal(enquiry.clientPhone,application.phone);
  const create = destinationId => user.createServiceProviderListing({
    destinationId, name:'Test desk', category:'legal', priceRate:'$90 / visit', priceAmount:90, description:'Test service',
  },userId,false);
  const local = await create(destinationId);
  const other = await create('other');
  const item = {collection:'serviceProviders',id:local,expectedOwnerId:userId};
  const expectedRevision=admin.reviewRevision(await read('partnerAccounts',partnerId));
  const link = assignListings => admin.updatePartnerAccountAdmin({
    expectedRevision,adminNotes:'Visible to applicant',staffNote:'Operator only',
    partnerId, status:'approved', verificationTier:'verified_partner', commissionOverridePct:12.5, assignListings,
  });
  await assert.rejects(link([item,{...item,id:other}]),/stale listing/);
  await assert.rejects(link([{...item,expectedOwnerId:adminId}]),/stale listing/);
  await assert.rejects(link([{...item,collection:'properties'}]),/wrong market/);
  const catalogId='other_track_'+tag;
  await env.withSecurityRulesDisabled(async ctx=>{
    await setDoc(doc(ctx.firestore(),'catalogVerticals',catalogId),{isActive:true,group:'experiences'});
    await setDoc(doc(ctx.firestore(),'catalogOfferings',catalogId),{
      id:catalogId,approvalStatus:'approved',ownerId:userId,destinationId,verticalId:catalogId,
    });
  });
  await assert.rejects(link([{...item,collection:'catalogOfferings',id:catalogId}]),/wrong market/);
  assert.equal((await read('catalogOfferings',catalogId)).partnerId,undefined);
  assert.equal((await read('serviceProviders',local)).partnerId,undefined);
  assert.equal((await read('partnerAccounts',partnerId)).status,'pending');
  await link([item]);
  assert.equal(await admin.partnerStaffNote(partnerId),'Operator only');
  await denied(user.partnerStaffNote(partnerId));
  const account=await read('partnerAccounts',partnerId);
  assert.equal(account.adminNotes,'Visible to applicant');
  assert.equal(account.staffNote,undefined);
  assert.equal((await read('enquiries','enq_'+partnerId)).status,'closed');
  await assert.rejects(link([item]));
  assert.equal((await read('partnerAccounts',partnerId)).commissionOverridePct,12.5);
  assert.equal((await read('serviceProviders',local)).partnerId,partnerId);
  assert.equal((await read('serviceProviders',other)).partnerId,undefined);
});

test('private buyer brief is one staff-only purchase thread and cannot be routed to a supplier',async()=>{
  const buyerBrief={purpose:'off_market',area:'Kamala',maxThb:12000000,contactAllowed:true}
  const input={userId,destinationId,enquiryType:'purchase_inquiry',buyerBrief,
    subjectTitle:'Private property search',message:'Find a home near Kamala',
    clientName:'Guest',clientEmail:'buyer@example.test',clientPhone:''}
  const id=await user.createCustomerEnquiry(input)
  const row=await read('enquiries',id)
  assert.deepEqual(row.buyerBrief,buyerBrief)
  assert.equal(row.enquiryType,'purchase_inquiry')
  assert.equal(await user.createCustomerEnquiry(input),id)
  const other=env.authenticatedContext('unrelatedSupplier',{email_verified:true}).firestore()
  await denied(getDocFromServer(doc(other,'enquiries',id)))
  await denied(user.createCustomerEnquiry({...input,targetOwnerId:'unrelatedSupplier'}))
  await denied(user.createCustomerEnquiry({...input,buyerBrief:{...buyerBrief,contactAllowed:false}}))
  await denied(user.createCustomerEnquiry({...input,buyerBrief:{...buyerBrief,maxThb:-1}}))
})

test('existing public property appends one unit without rewriting parent settings or existing children', async () => {
 const complex={...listing,title:'Existing QA complex',propertyCode:'QA-PARENT',listingScope:'portfolio_in_project',area:'Kata',galleryImages:['https://example.test/condo.webp'],propertyClass:'condo',dealModes:['rent_long'],ownershipType:'freehold',description:'Keep this description'};
 const unit={name:'First QA',unitCode:'A1',building:'A',bedrooms:1,bathrooms:1,areaSqm:35,viewType:'Garden',pricePerMonth:800,pricePerNight:0,salePrice:0,availableCount:1};
 const id=await admin.createPropertyComplex({complex,units:[unit,{...unit,name:'Second QA',unitCode:'A2',pricePerMonth:900}],structure:{phases:[{id:'phase_qa',name:'Phase QA',order:1,constructionStage:'handover_ready'}],buildings:[{id:'building_qa',name:'A',phaseId:'phase_qa'}]},userId:adminId,isAdmin:true});
 const before=await read('properties',id);
 const prior=await Promise.all(before.unitSummaries.map(u=>read('properties',id,'unitTypes',u.unitId)));
 const append=(u,revision=before.updatedAt)=>admin.updatePropertyComplex({propertyId:id,expectedUpdatedAt:revision,userId:adminId,isAdmin:true,appendUnitsOnly:true,patch:{},units:[u]});
 await assert.rejects(append({...unit,name:'Dup'}),/Duplicate unit code/i);
 await assert.rejects(append({...unit,unitCode:'A3',pricePerMonth:0}),/Invalid unit/i);
 await append({...unit,unitCode:'A3',name:'Third QA',pricePerMonth:700});
 const after=await read('properties',id);
 assert.equal(after.unitSummaries.length,3);
 assert.deepEqual(after.unitSummaries.slice(0,2),before.unitSummaries);
 assert.equal(after.unitSummaries[2].pricePerMonth,700);
 assert.equal(after.minPricePerMonth,700);
 assert.equal(after.approvalStatus,'approved');
 const comparable=({updatedAt,unitSummaries,minPricePerMonth,minPricePerNight,minSalePrice,...rest})=>rest;
 assert.deepEqual(comparable(after),comparable(before));
 assert.deepEqual(await Promise.all(before.unitSummaries.map(u=>read('properties',id,'unitTypes',u.unitId))),prior);
 const added=await read('properties',id,'unitTypes',after.unitSummaries[2].unitId);assert.equal(added.propertyId,id);assert.equal(added.ownerId,before.ownerId);assert.equal(added.buildingId,'building_qa');assert.equal(added.phaseId,'phase_qa');
 await assert.rejects(append({...unit,unitCode:'A4'}),/property_edit_conflict/);
 const visible=(await guest.readWorkspaceScope(undefined,Promise.resolve(null),()=>true)).complexes.find(p=>p.id===id);
 assert.equal(visible.unitSummaries.length,3); assert.equal(visible.minPricePerMonth,700);
});
