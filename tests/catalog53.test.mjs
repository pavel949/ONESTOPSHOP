import {matchesStayType} from '../src/domain/residenceOffers';
import { EMPTY_BUY_CRITERIA, isForSale, isBuyCriteriaEmpty } from '../src/domain/buySearch';
import {areaKey,homeInDistricts,inDistricts} from '../src/domain/areaNames';
import {shortStayMatch} from '../src/domain/shortStaySearch';
import {hasAmenities} from '../src/domain/stayAmenities';
import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { inventoryAvailabilityHarness } from './inventoryAvailabilityHarness';

// Real client functions, different SDK contexts, local rules. No Firebase project config.
let env, admin, user, guest, db, inputs, userDb, availabilityServer, adminApp;
let offline = false;
const adminId = 'admin53',
  userId = 'buyer53';
async function bundle(enable) {
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: [
        "export * from './src/services/firestoreService'",
        "export * from './src/services/inventory'",
        "export { resolvePropertyGallery } from './src/assets/media'",
        "export {bind} from './src/firebase'",
      ].join(';\n'),
    },
    define: { 'import.meta.env': JSON.stringify({ DEV: enable, VITE_CATALOG_PREVIEW: String(enable) }) },
    loader: { '.webp': 'file', '.jpg': 'file', '.png': 'file' },
    outdir: 'out',
    bundle: true,
    banner: { js: 'const fetch=(path,init)=>globalThis.fetch(new URL(path,' + JSON.stringify(availabilityServer.origin) + '),init);' },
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
              'export let db, auth; export function bind(v,uid){db=v;auth={currentUser:uid?{uid}:null}}; export const OperationType={}; export function handleFirestoreError(e){throw e}; export function isBootstrappedAdmin(){return false}',
          }));
        },
      },
    ],
  });
  return (
    'data:text/javascript;base64,' +
    Buffer.from(
      result.outputFiles.find((f) => f.path.endsWith('.js')).text + '\n//# sourceURL=catalog53.mjs',
    ).toString('base64')
  );
}

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-catalog53',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const store = ctx.firestore();
    await setDoc(doc(store, 'admins', adminId), { active: true });
  });
  adminApp = initializeApp({ projectId: 'demo-catalog53' }, 'inventory-catalog53');
  availabilityServer = await inventoryAvailabilityHarness(getFirestore(adminApp));
  const url = await bundle(true);
  const client = async (uid, source = url) => {
    const api = await import(source + '#' + uid);
    const ctx = uid
      ? env.authenticatedContext(uid, { email_verified: true, email: uid + '@example.test' })
      : env.unauthenticatedContext();
    const store = ctx.firestore();
    api.bind(store, uid);
    if (uid === userId) userDb = store;
    if (uid === adminId && source === url) db = store;
    return api;
  };
  admin = await client(adminId);
  user = await client(userId);
  guest = await client('');
  if (!(await guest.checkCatalogSeeded())) await admin.seedProductionCatalog(adminId);
  inputs = {
    propertyComplexes: await guest.fetchPropertyComplexes(),
    catalogOfferings: await guest.fetchCatalogOfferings(),
    catalogVerticals: await guest.fetchCatalogVerticals(),
    serviceProviders: await guest.fetchServiceProviders(),
    charters: await guest.fetchCharters(),
    reviews: [],
    LIFE_SITUATIONS_CATALOG: [],
  };
});
after(async () => {
  await availabilityServer?.close();
  if (adminApp) await deleteApp(adminApp);
  await env?.cleanup();
});
import * as storefront from '../src/domain/storefrontSearch';
import {showcase,saleSlice,eligibleSales} from '../src/domain/projectShowcase'
import {matchOfferingToExperienceShowcase} from '../src/domain/dailyCollections'
import {vehicleInventory} from '../src/domain/vehicleInventory'
import {vehicleKey,vehicleMatches} from '../src/domain/vehicleTerms'
import {anyBoat,yachtMatches} from '../src/domain/yachtOptions'
import {anyDining,fitsDining,liveVenue} from '../src/domain/diningDiscovery'
import {getThbPerUsd} from '../src/domain/seasonRules'
import {departureTimes,requestSessions,offersChildFare} from '../src/domain/tourPrograms'
import {subcategoryLabel} from '../src/domain/catalogTaxonomy.ts';
import * as treeNodes from '../src/domain/marketTree';
import { cuisines } from '../src/domain/localMarkets';
import {projectForMarket} from '../src/domain/projectInventory.ts';
import * as selectors from '../src/domain/market.ts';
import { getPropertyDisplayCode } from '../src/utils/contactRouting.ts';
import { matchesBilingualQuery } from '../src/i18n.tsx';
import { enumLabel } from '../src/utils/enumLabels.ts';
import { federatedSearch } from '../src/utils/federatedSearch.ts';
import {guestCatalogOfferings} from '../src/domain/guestCatalog.ts';

// Run the application's selectors verbatim over known records read as a guest.
function extract(file, names) {
  const path = 'src/' + (file === 'App' ? '' : 'components/') + file + '.tsx';
  const tree = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const expr = new Map();
  function walk(n) {
    if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) &&
        n.initializer?.getText(tree).startsWith('vehicleInventory('))
      expr.set('inventorySetup','const '+n.getText(tree)+';');
    if (ts.isVariableDeclaration(n) && names.includes(n.name.getText(tree)))
      expr.set(n.name.getText(tree), 'const ' + n.getText(tree) + ';');
    if (ts.isFunctionDeclaration(n) && n.name && names.includes(n.name.text))
      expr.set(n.name.text, n.getText(tree).replace(/^export /, ''));
    ts.forEachChild(n, walk);
  }
  walk(tree);
  assert.equal(expr.size, names.length);
  const code = ts.transpile(names.map((n) => expr.get(n)).join('\n'), { target: ts.ScriptTarget.ES2022 });
  return (values) => {
    const context = {
      isForSale,isBuyCriteriaEmpty,areaKey,inDistricts,homeInDistricts,saleSlice,eligibleSales,vehicleInventory,vehicleKey,vehicleMatches,termRegistry:{},gear:'all',
      boatFilter:anyBoat,boatTerms:{},yachtMatches,programs:{},freeCancel:false,guideLang:'',departureTimes,
      projectForMarket, guideLinks: {}, ...selectors, ...storefront, ...treeNodes, cuisines,
      // No extra quick filters or local label overrides in this fixture.
      situations:[],
      // Editorial content is not part of this fixture.
      destinationEvents:[],destinationPlaces:[],matchOfferingToExperienceShowcase,
      areas:[],classes:[],browse: {matches:()=>true,count:0}, shelf:{find:()=>undefined,text:()=>''},
      useMemo: (fn) => fn(),
      guestCatalogOfferings,
      preview: false,
      getPropertyDisplayCode,
      subcategoryLabel,
      matchesBilingualQuery,
      enumLabel,
      ...values,
    };
    return Function(
      ...Object.keys(context),
      code + '\nreturn {' + names.filter(k=>k!=='inventorySetup').join(',') + '}',
    )(...Object.values(context));
  };
}
const app = extract('App', ['guestOfferings', 'market', 'marketplaceStats', 'searchSources']);
test('production guest search drops showcase entries but preserves the original offer', () => {
  const original = inputs.catalogOfferings.find(row => row.approvalStatus === 'approved' && row.sample !== true);
  assert.ok(original);
  const sample = {...original, id: 'sample-acceptance53', sample: true};
  const result = app({...inputs, activeDestinationId: original.destinationId, catalogOfferings: [original, sample]});
  assert.deepEqual(result.guestOfferings, [original]);
  assert.ok(result.searchSources.offerings.some(row => row.id === original.id));
  assert.ok(!result.searchSources.offerings.some(row => row.id === sample.id));
});
const rentals = extract('RealEstateHub', ['amenityTags', 'listingPhotos', 'unifiedItems', 'stayMatches', 'filteredItems']);
const buy = extract('InvestmentRealEstate', ['saleComplexes','settings','eligibleProjects','saleRows','filteredProperties']);
const trips = extract('ExperiencesAndCatalog', [
  'parseDurationHours',
  'hasIncludedTransfer',
  'experienceVerticals','verticalById','getSubcategoryLabel','guests','tourPath','fleetPath',
  'scopedOfferings',
  'nicheOfferings',
  'fleetNiche','localYachts','toursOnly','boatOnly','restaurantNiche',
  'filteredOfferings',
  'scopedCharters',
]);
// The extracted UI callback has the same Shelf contract as the application, even
// when there is no persisted override. A custom caption changes presentation, not its ID.
const tripCaption=extract('ExperiencesAndCatalog',['getSubcategoryLabel']);
test('stored experience caption uses the stable subcategory key and falls back without an override',()=>{
  const id='Sailing Catamarans',seen=[];
  const caption={ru:'Проверенная подпись',en:'Registry caption',rank:20};
  for(const lang of ['ru','en']){
    const t=(ru,en)=>lang==='ru'?ru:en;
    const fallback=tripCaption({lang,t}).getSubcategoryLabel(id);
    assert.equal(fallback,subcategoryLabel(id,lang));
    const read=tripCaption({lang,t,shelf:{find:(scope,level,node)=>{seen.push([scope,level,node.id]);return caption},text:()=>''}}).getSubcategoryLabel;
    assert.equal(read(id),lang==='ru'?caption.ru:caption.en);
  }
  assert.deepEqual(seen,[['experiences',1,id],['experiences',1,id]]);
});

const service = extract('ServicesMarketplace', [
  'verticalById','offeringPath','carKey','offerKey','providerKey','rawCars','rawOffers','rawProviders','inventorySetup','localCars',
  'scopedOfferings','scopedProviders',
  'matchesOfferingFilter','matchesProviderFilter','nicheProviders','nicheOffers','nicheCars',
  'q',
  'areaMatchesText',
  'inServiceArea',
  'filteredOfferings',
  'filteredProviders',
  'scopedCars',
  'showCarsSection',
]);
function view(destinationId, searchQuery = '', lang = 'ru', extra = {}) {
  const { market, marketplaceStats, searchSources } = app({ ...inputs, activeDestinationId: destinationId });
  const base = {
    ...inputs,
    criteria: {},
    promotions: [],
    destinationId,
    complexes: market.projects,
    lang,
    searchQuery,
    sortBy: 'featured',
    t: (ru, en) => (lang === 'ru' ? ru : en),
  };
  const homes = rentals({
    shortStayMatch,hasAmenities,matchesStayType,checkInDate:'2030-03-01',checkOutDate:'2030-03-31',bookings:[],
    ...base,
    resolvePropertyGallery: guest.resolvePropertyGallery,
    marketMode: 'all',
    searchArea: '',
    categoryTab: 'all',
    guestsCount: 1,
    minBedrooms: 0,
    maxMonthlyBudget: 0,
    ownershipFilter: 'all',
    instantBookOnly: false,
    wanted: [],
    minBudget: 0,
  });
  const sales = buy({
    ...base,
    rows: showcase(destinationId,base.complexes,()=>undefined,{}),
    criteria: EMPTY_BUY_CRITERIA,
    searchIdOrTitle: '',
    criteriaActive: false,
    activeSection: 'all',
    savedOnly: false, savedHomeIds: [], minBedCount: 0,
  });
  const marine = trips({
    ...base,
    withKids:false, diningFilters:anyDining, diningCount:0, ratesPerUsd:{THB:getThbPerUsd()},
    fitsDining,liveVenue,requestSessions,offersChildFare,
    offerings: market.tours,
    verticals: inputs.catalogVerticals,
    charters: market.yachts,
    selectedVerticalId: 'all',
    selectedSubcategory: 'All',
    inHouseOnly: false,
    transferOnly: false,
    pricingScopeFilter: 'all',
    dateFilter: '',
    busyOnDate: undefined,
    minGuests: 0,
    capacityFilter: 'all',
    durationFilter: 'all',
    inventoryResourceId: guest.inventoryResourceId,
    ...extra,
  });
  const work = service({
    ...base,
    catalogOfferings: market.services,
    providers: market.providers,
    carCharters: market.cars,
    selectedCategory: 'All',
    teamFilter: 'all',
    billingFilter: 'all',
    areaFilter: 'All', serviceArea: '',
    carCapacityFilter: 'all',
    canonicalServiceCategories: [],
  });
  return {
    marketplaceStats,
    searchSources,
    stays: homes.filteredItems,
    investments: sales.filteredProperties,
    experiences: [...marine.filteredOfferings, ...(marine.fleetNiche ? marine.scopedCharters : [])],
    services: [
      ...work.filteredOfferings,
      ...work.filteredProviders,
      ...(work.showCarsSection ? work.scopedCars : []),
    ],
  };
}

const city = {
  phuket: [
    'prop_phuket_resort_1 prop_phuket_condo_layan prop_phuket_newbuild_1 prop_phuket_newbuild_2 prop_phuket_villa_resale',
    'off_sea_catamaran_phuket off_sea_yacht_phuket off_show_carnival_phuket off_food_chef_phuket off_wellness_villa_phuket off_nature_golf_phuket ch_yacht_1 off_beachclub_phuket off_cookclass_phuket off_dive_phuket off_elephants_phuket off_fishing_phuket off_foodtour_phuket off_icebath_phuket off_island_phuket off_jungle_phuket off_massage_phuket off_mtfitness_phuket off_muaythai_phuket off_sunsetdinner_phuket off_temples_phuket off_wine_phuket off_yoga_phuket',
    'off_care_clean_phuket off_care_repair_phuket off_care_pest_phuket off_care_turnkey_phuket off_concierge_fasttrack_phuket off_concierge_transfer_phuket off_biz_company_phuket off_biz_tax_phuket prov_1 prov_2 prov_household_phuket ch_car_1 ch_car_2 off_boattransfer_phuket off_poolgarden_phuket off_rentalbike_phuket off_visafiling_phuket',
    [215, 185000, 22, 28],
  ],
  bali: [
    'prop_bali_newbuild_1 prop_bali_resort_1',
    'off_sea_bali_penida off_wellness_ubud ch_yacht_bal_1',
    'off_biz_pma_bali prov_bal_1 prov_bal_fasttrack ch_car_bal_1',
    [210, 295000, 160, 85],
  ],
  chiang_mai: [
    'prop_cm_condo_1',
    '',
    'prov_cm_1 prov_cm_transfer ch_car_cm_1',
    [undefined, 128000, undefined, 40],
  ],
};
const ids = (rows) => rows.map((x) => x.id).sort();
for (const [dest, [homes, experiences, services, prices]] of Object.entries(city)) {
  test('OSS-18 ' + dest + ' catalog IDs, counts and positive USD minima', () => {
    const v = view(dest);
    for (const [i, k] of ['stays', 'investments', 'experiences', 'services'].entries()) {
      const rentalIds = homes.split(' ').filter(id=>!['prop_phuket_newbuild_2','prop_bali_newbuild_1'].includes(id)).join(' ');
      const expected = [rentalIds, homes, experiences, services][i].split(' ').filter(Boolean).sort();
      assert.deepEqual(ids(v[k]), expected, k);
      assert.equal(v.marketplaceStats[k].count, expected.length, k);
      assert.equal(v.marketplaceStats[k].fromUsd, prices[i], k);
      const values = v[k]
        .map((x) =>
          i === 0 ? x.minPricePerNight : i === 1 ? x.minSalePrice : (x.pricePerDay ?? x.priceAmount),
        )
        .filter((x) => x > 0);
      assert.equal(values.length ? Math.min(...values) : undefined, prices[i], k);
    }
  });
}
const cat = 'off_sea_catamaran_phuket',
  yacht = 'ch_yacht_1';
for (const lang of ['ru', 'en']) {
  for (const [phrase, group, id] of [
    ['катамаран', 'experiences', cat],
    ['Генеральная уборка', 'services', 'off_care_clean_phuket'],
    ['Catamaran', 'experiences', cat],
    ['Deep Clean', 'services', 'off_care_clean_phuket'],
    ['Linen Villa', 'services', 'off_care_clean_phuket'],
    ['катамараны', 'experiences', cat],
  ]) {
    test('OSS-19 ' + lang + ' ' + phrase, () => {
      const v = view('phuket', phrase, lang);
      const hits = federatedSearch(phrase, v.searchSources, { destinationId: 'phuket', isRu: lang === 'ru' });
      // The household provider also advertises AC deep cleaning (seedCatalog.ts).
      const expected = phrase === 'Deep Clean' ? [id, 'prov_household_phuket'] : [id];
      assert.deepEqual(ids(hits.groups[group]), expected, 'homepage');
      assert.deepEqual(ids(v[group]), expected, 'marketplace');
      for (const hit of hits.groups[group]) {
        const item = v[group].find((row) => row.id === hit.id);
        assert.equal(
          hit.title,
          lang === 'ru' ? item.titleRu || item.nameRu || item.title || item.name : item.title || item.name,
        );
      }
    });
  }
}

test('OSS-20 open catalog reacts to locks and release only on June 2', async t => {
  const dateFilter = '2031-06-02',
    resources = [cat, yacht];
  const reference = 'audit53_lock';
  await admin.releaseInventoryLocks(reference);
  let latest;
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, args) => {
    if (offline && String(url) === availabilityServer.origin + '/api/inventory/availability')
      return Promise.reject(new Error('Offline'));
    return realFetch(url, args);
  });
  const stop = guest.watchResourcesLockedOn(dateFilter, (set) => {
    latest = set;
  }, 80);
  const matching = (busyOnDate) =>
    ids(view('phuket', '', 'ru', { dateFilter, busyOnDate }).experiences).filter((id) =>
      resources.includes(id),
    );
  async function waitFor(count) {
    const end = Date.now() + 8000;
    while (latest?.size !== count && Date.now() < end)
      await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(latest?.size, count);
  }
  try {
    assert.deepEqual(matching(null), []);
    await waitFor(0);
    assert.deepEqual(matching(latest), resources.slice().sort());
    offline = true;
    const deadline = Date.now() + 5000;
    while (latest !== null && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(latest, null);
    offline = false;
    await waitFor(0);
    // The server holds these dates: a browser may hold them only together with a new booking.
    const server = getFirestore(adminApp);
    await Promise.all(resources.map((resourceId) =>
      server.doc('inventoryLocks/' + resourceId + '__' + dateFilter).create({
        resourceId,
        slot: dateFilter,
        bookingId: reference,
        userId: adminId,
        createdAt: new Date(),
      })));
    await waitFor(2);
    assert.deepEqual(matching(latest), []);
    for (const base of resources)
      await assert.rejects(
        user.stageInventoryLocks({
          base,
          batch: writeBatch(userDb),
          nights: [dateFilter],
          bookingId: 'second',
          userId,
        }),
        /Dates no longer available/,
      );
    for (const date of ['2031-06-01', '2031-06-03']) {
      const busyOnDate = await guest.fetchResourcesLockedOn(date);
      const rows = view('phuket', '', 'ru', { dateFilter: date, busyOnDate }).experiences;
      assert.deepEqual(
        ids(rows).filter((id) => resources.includes(id)),
        resources.slice().sort(),
      );
    }
    await admin.releaseInventoryLocks(reference);
    await waitFor(0);
    assert.deepEqual(matching(latest), resources.slice().sort());
  } finally {
    offline = false;
    stop();
    await admin.releaseInventoryLocks(reference);
  }
});
