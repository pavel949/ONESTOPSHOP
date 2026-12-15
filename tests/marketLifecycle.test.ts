/** Run sequentially alongside rules.test.ts in the demo-onestop Firestore emulator.
 * Exercise real rule-authorized writes and reads plus the search engine, without a browser. */
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, doc, getDocFromServer, getDocsFromServer, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { experienceVertical, saleProject } from '../src/domain/market';
import { hideMigrated, investmentToProject, stayToProject } from '../src/domain/legacyMigration';
import { changePropertyPublication, changePublication } from '../src/services/supplierPublication';
import { federatedSearch, type MarketGroup, type SearchHit, type SearchSources } from '../src/utils/federatedSearch';
import type { CatalogOffering, CatalogVertical, CharterListing, InvestmentProperty, PropertyComplex, StayListing } from '../src/types';

const suffix = Date.now().toString(36);
const ownerId = 'publisher_' + suffix;
const adminId = 'moderator_' + suffix;
const destinationId = 'phuket';
const timestamps = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const patch = (approvalStatus: 'approved' | 'rejected') => ({ approvalStatus, updatedAt: serverTimestamp() });
type Market = 'properties' | 'charters' | 'catalogOfferings';
type Legacy = 'stays' | 'investmentProperties';
let env: RulesTestEnvironment;
let owner: Firestore, admin: Firestore, guest: Firestore, stranger: Firestore;

before(async () => {
  const target = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(target, /^(127\.0\.0\.1|localhost):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: { host: target.split(':')[0], port: Number(target.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') },
  });
  const account = (uid: string) => env.authenticatedContext(uid, {
    email: uid + '@example.test', email_verified: true,
  }).firestore() as unknown as Firestore;
  owner = account(ownerId);
  admin = account(adminId);
  stranger = account('unrelated_' + suffix);
  guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, 'admins', adminId), { uid: adminId, active: true });
    for (const group of ['experiences', 'mobility', 'custom']) {
      const id = group + '_' + suffix;
      await setDoc(doc(db, 'catalogVerticals', id), { id, group, isActive: true, subcategories: ['Demo'] });
    }
  });
});
after(async () => env?.cleanup());

async function findApproved(col: Market | Legacy, id: string) {
  const result = await getDocsFromServer(query(collection(guest, col), where('approvalStatus', '==', 'approved')));
  return result.docs.find(s => s.id === id)?.data();
}

// Mirror App.searchSources: old stays and investment documents do not populate search directly.
async function search(col: Market, id: string, title: string, expected?: [MarketGroup, number, SearchHit['priceUnit']]) {
  const item = await findApproved(col, id);
  const sources: SearchSources = {
    complexes: [], stays: [], offerings: [], charters: [], providers: [], investments: [], situations: [],
  };
  if (!expected) {
    assert.equal(item, undefined);
    await assertFails(getDocFromServer(doc(guest, col, id)));
  } else {
    assert.ok(item);
    assert.equal(item.ownerId, ownerId);
    assert.equal(item.title, title);
    if (col === 'properties') {
      sources.complexes = [item as PropertyComplex];
      sources.saleIds = new Set(sources.complexes.filter(saleProject).map(c => c.id));
    } else if (col === 'charters') {
      sources.charters = [item as CharterListing];
    } else {
      const vertical = await getDocFromServer(doc(guest, 'catalogVerticals', item.verticalId));
      const mobility=vertical.data()?.group==='mobility';
      assert.equal(experienceVertical(vertical.data() as CatalogVertical),!mobility);
      sources.verticals=[vertical.data() as CatalogVertical];
      sources.offerings = [item as CatalogOffering];
    }
  }
  const hits = (destinationId: string) => Object.values(federatedSearch(title, sources, { isRu: false, destinationId }).groups)
    .flat().map(h => [h.id, h.group, h.priceUsd, h.priceUnit]);
  assert.deepEqual(hits(destinationId), expected ? [[id, ...expected]] : []);
  assert.deepEqual(hits('bali'), []);
}

async function submit(col: Market | Legacy, id: string, body: object) {
  const ref = doc(owner, col, id);
  await setDoc(ref, { ...body, id, ownerId, destinationId, approvalStatus: 'pending', ...timestamps() });
  assert.equal((await getDocFromServer(doc(admin, col, id))).get('approvalStatus'), 'pending');
  await assertFails(updateDoc(ref, patch('approved')));
  await assertFails(updateDoc(doc(stranger, col, id), { title: 'Other publisher', updatedAt: serverTimestamp() }));
  assert.equal(await findApproved(col, id), undefined);
}

const common = { area: 'Kata', image: 'https://example.test/listing.jpg', description: 'Synthetic fixture' };
const property = {
  ...common, propertyClass: 'condo', ownershipType: 'freehold', minPricePerNight: 0, minPricePerMonth: 0,
  minSalePrice: 0, projectedYield: 0, occupancyRate: 0, adr: 0, rating: 0, amenities: [], unitSummaries: [], managedByTeam: false,
};
interface Scenario {
  label: string;
  col: Market;
  fields: object;
  expected: [MarketGroup, number, SearchHit['priceUnit']];
}
const scenarios: Scenario[] = [
  { label: 'nightly', col: 'properties', fields: { ...property, dealModes: ['rent_short'], minPricePerNight: 140 }, expected: ['rentals', 140, 'night'] },
  { label: 'monthly', col: 'properties', fields: { ...property, dealModes: ['rent_long'], minPricePerMonth: 1800 }, expected: ['rentals', 1800, 'month'] },
];
for (const mode of ['buy_new', 'buy_resale', 'buy_assignment']) {
  scenarios.push({ label: mode, col: 'properties', fields: { ...property, dealModes: [mode], minSalePrice: 175000 }, expected: ['buy', 175000, 'total'] });
}
for (const category of ['car', 'yacht']) {
  scenarios.push({ label: category, col: 'charters',
    fields: { ...common, category, pricePerDay: 90, pricePerWeek: 550, capacity: 4, specs: 'Demo type' },
    expected: [category === 'car' ? 'services' : 'experiences', 90, 'day'] });
}
for (const group of ['experiences', 'mobility', 'custom']) {
  scenarios.push({ label: group, col: 'catalogOfferings',
    fields: { ...common, verticalId: group + '_' + suffix, subcategory: 'Demo', pricingUnit: 'per_person',
      priceAmount: 45, durationLabel: '2 hours', capacity: 8, highlights: [], customAttributes: {}, managedByInHouseTeam: false },
    expected: [group==='mobility'?'services':'experiences', 45, 'item'] });
}

describe('publication, guest discovery and withdrawal', () => {
  for (const { label, col, fields, expected } of scenarios) {
    it(label, async () => {
      const id = label + '_' + suffix;
      const title = 'Demo ' + id;
      await submit(col, id, { ...fields, title: 'Draft' });
      await updateDoc(doc(owner, col, id), { title, updatedAt: serverTimestamp() });
      await search(col, id, title);
      const ref = doc(admin, col, id);
      const moderate = async (type: 'approve' | 'withdraw') => {
        if (col === 'catalogOfferings') {
          const row = (await getDocFromServer(ref)).data() as CatalogOffering;
          return changePublication(admin, row, { type });
        }
        return updateDoc(ref, patch(type === 'approve' ? 'approved' : 'rejected'));
      };
      await moderate('approve');
      await search(col, id, title, expected);
      if(col==='properties') {
        const row=(await getDocFromServer(ref)).data() as PropertyComplex;
        await assertFails(updateDoc(doc(stranger,col,id),patch('rejected')));
        await changePropertyPublication(owner,row,ownerId);
        await search(col,id,title);
        await assert.rejects(changePropertyPublication(owner,row,ownerId),/stale/);
        await changePropertyPublication(owner,(await getDocFromServer(ref)).data() as PropertyComplex,ownerId);
        assert.equal((await getDocFromServer(ref)).get('approvalStatus'),'pending');
        await moderate('approve');
      }
      await moderate('withdraw');
      await search(col, id, title);
      assert.equal((await getDocFromServer(doc(owner, col, id))).get('approvalStatus'), 'rejected');
    });
  }

  for (const col of ['stays', 'investmentProperties'] as const) {
    it(col + ' requires migration before unified search; withdraw both records', async () => {
      const id = col + '_' + suffix;
      const title = 'Legacy ' + id;
      const stay = col === 'stays';
      await submit(col, id, { ...common, title, occupancyRate: 0, ...(stay
        ? { type: 'villa', pricePerNight: 150, pricePerMonth: 2100, rating: 0, amenities: [], adr: 0 }
        : { purchasePrice: 200000, projectedYield: 0, annualRevenue: 0, maintenanceCost: 0, status: 'available' }) });
      await updateDoc(doc(admin, col, id), patch('approved'));
      const legacy = await findApproved(col, id);
      assert.ok(legacy);
      const { project, unitType } = stay ? stayToProject(legacy as StayListing) : investmentToProject(legacy as InvestmentProperty);
      assert.equal(await findApproved('properties', project.id), undefined);
      const projectRef = doc(admin, 'properties', project.id);
      const batch = writeBatch(admin);
      batch.set(projectRef, { ...project, ...timestamps() });
      batch.set(doc(projectRef, 'unitTypes', unitType.id), { ...unitType, ...timestamps() });
      await batch.commit();
      assert.deepEqual(hideMigrated([{ id }], [project], stay ? 'stay' : 'investment'), []);
      await search('properties', project.id, title, stay ? ['rentals', 2100, 'month'] : ['buy', 200000, 'total']);
      const withdraw = writeBatch(admin);
      withdraw.update(projectRef, patch('rejected'));
      withdraw.update(doc(admin, col, id), patch('rejected'));
      await withdraw.commit();
      await search('properties', project.id, title);
      assert.equal(await findApproved(col, id), undefined);
      await assertFails(getDocFromServer(doc(guest, 'properties', project.id, 'unitTypes', unitType.id)));
    });
  }
});

it('assigned property manager can maintain only the delegated inventory', async () => {
  const assigned = 'managed_' + suffix;
  const other = 'retained_' + suffix;
  const managerId = 'unrelated_' + suffix;
  const data = {...property,title:'Managed condo',dealModes:['rent_long'],minPricePerMonth:800};
  for (const id of [assigned,other]) await submit('properties',id,data);
  await updateDoc(doc(admin,'properties',assigned),{ownerId:managerId,updatedAt:serverTimestamp()});
  const managed = doc(stranger,'properties',assigned);
  const price = {minPricePerMonth:950,updatedAt:serverTimestamp()};
  await updateDoc(managed,price);
  assert.equal((await getDocFromServer(managed)).get('minPricePerMonth'),950);
  await assertFails(updateDoc(managed,patch('approved')));
  await assertFails(getDocFromServer(doc(stranger,'properties',other)));
  await assertFails(updateDoc(doc(stranger,'properties',other),price));
  await assertFails(updateDoc(doc(owner,'properties',assigned),price));
});

it('only administrators publish marketplace terms, guests read and edits replace the visible version',async()=>{
 for(const [prefix,key] of [['vehicles','terms'],['yachts','boats'],['tour_programs','programs']]){
  const id=prefix+'_'+suffix
  const ref=(db:Firestore)=>doc(db,'platformRegistries',id)
  const data=(value:string)=>({id,registryType:'taxonomies',payload:{[key]:{sku:{conditions:value}}},updatedAt:serverTimestamp()})
  await assertFails(setDoc(ref(owner),data('reject')))
  await setDoc(ref(admin),data('first'))
  await assertFails(setDoc(ref(stranger),data('overwrite')))
  assert.equal((await getDocFromServer(ref(guest))).data()?.payload[key].sku.conditions,'first')
  await setDoc(ref(admin),data('edited'))
  assert.equal((await getDocFromServer(ref(guest))).data()?.payload[key].sku.conditions,'edited')
 }
})
