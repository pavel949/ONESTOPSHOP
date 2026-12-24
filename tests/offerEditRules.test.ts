// Emulator test: admin edits to bundled cards and stored listings.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, it } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as fs from 'firebase/firestore';
import { dormantCatalogSections } from '../src/domain/catalogSections';
import { initializeCatalogTaxonomy, readCatalogTaxonomy } from '../src/services/catalogTaxonomyStore';
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore';
import { changePublication, type SupplierListing } from '../src/services/supplierPublication';
import { inquiryReferenceRecords } from '../src/domain/inquiryReferences';
import { registerInquiryReferenceImport } from '../server/inquiryReferenceImport';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { materializeSiteCards } from '../src/services/materializeSiteCards';
import { siteCardRecord } from '../src/domain/siteCards';

let env: RulesTestEnvironment;
const claims = { email_verified: true, email: 'x@example.com' };
const admin = () => env.authenticatedContext('adminA', claims).firestore();
const guest = () => env.authenticatedContext('guestA', claims).firestore();
const anon = () => env.unauthenticatedContext().firestore();

const offering = {
  id: 'off_1', destinationId: 'phuket', verticalId: 'sea_programs', subcategory: 'Sailing', title: 'Sunset sail',
  area: 'Chalong', pricingUnit: 'per_trip', priceAmount: 400, durationLabel: '4 h', capacity: 10, highlights: [],
  customAttributes: {}, managedByInHouseTeam: true, image: '', description: 'Four hours at sea.', ownerId: 'adminA',
  approvalStatus: 'approved', createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':').pop() || 8080) },
  });
});
after(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'admins', 'adminA'), { active: true });
    await setDoc(doc(ctx.firestore(), 'catalogOfferings', 'off_1'), offering);
  });
});

const edit = (extra: Record<string, unknown> = {}) => ({
  id: 'hkt_trip_elephant-care', priceThb: 3200, titleRu: 'Слоны в Чалонге', hidden: false,
  updatedBy: 'adminA', updatedAt: serverTimestamp(), ...extra,
});

it('only an admin writes a card edit, and anyone reads it', async () => {
  const path = ['offerEdits', 'hkt_trip_elephant-care'] as const;
  await assertFails(setDoc(doc(guest(), ...path), edit({ updatedBy: 'guestA' })));
  await assertSucceeds(setDoc(doc(admin(), ...path), edit()));
  await assertSucceeds(getDoc(doc(anon(), ...path)));
  await assertSucceeds(setDoc(doc(admin(), ...path), edit({ priceThb: null })));
  await assertFails(deleteDoc(doc(guest(), ...path)));
  await assertSucceeds(deleteDoc(doc(admin(), ...path)));
});

it('a card edit refuses unknown fields, bad ids, bad prices and insecure images', async () => {
  await assertFails(setDoc(doc(admin(), 'offerEdits', 'hkt_trip_elephant-care'), edit({ commissionPct: 30 })));
  await assertFails(setDoc(doc(admin(), 'offerEdits', 'stays_1'), edit({ id: 'stays_1' })));
  await assertFails(setDoc(doc(admin(), 'offerEdits', 'hkt_trip_elephant-care'), edit({ priceThb: 0 })));
  await assertFails(setDoc(doc(admin(), 'offerEdits', 'hkt_trip_elephant-care'), edit({ image: 'http://example.com/a.jpg' })));
  await assertFails(setDoc(doc(admin(), 'offerEdits', 'hkt_trip_elephant-care'), edit({ updatedBy: 'someoneElse' })));
});

const read = async () => {
  let data: Record<string, unknown> | undefined;
  await env.withSecurityRulesDisabled(async (ctx) => { data = (await getDoc(doc(ctx.firestore(), 'catalogOfferings', 'off_1'))).data(); });
  return data!;
};

it('an admin corrects a live offer in the shared publication flow; a partner cannot', async () => {
  const row = (await read()) as unknown as SupplierListing;
  const edit = { type: 'edit' as const, title: 'Sunset sail', description: 'Four hours at sea.', priceAmount: 450 };
  const asAdmin = { ...edit, admin: { titleRu: 'Закат под парусом', descriptionRu: 'Четыре часа в море.', image: 'https://cdn.example.com/s.webp' } };
  await assert.rejects(changePublication(guest() as never, row, edit), /invalid/);
  // A forged admin edit from a partner is still denied by the rules.
  await assertFails(changePublication(guest() as never, row, asAdmin));
  await changePublication(admin() as never, row, asAdmin);
  const saved = await read();
  assert.equal(saved.priceAmount, 450);
  assert.equal(saved.titleRu, 'Закат под парусом');
  assert.equal(saved.approvalStatus, 'approved');
  // The stored version changed, so the old copy is refused instead of overwriting it.
  await assert.rejects(changePublication(admin() as never, row, edit), /stale/);
});

it('projects, places and resale prices use the same edit record; only a sale may exceed the card price limit', async () => {
  const put = (id: string, extra: Record<string, unknown>) => setDoc(doc(admin(), 'offerEdits', id), { id, updatedBy: 'adminA', updatedAt: serverTimestamp(), ...extra });
  await assertSucceeds(put('site_capri-residence-bang-tao', { titleEn: 'Capri' }));
  await assertSucceeds(put('sale_H608', { priceThb: 5400000 }));
  await assertFails(put('site_dining-baan-talay', { priceThb: 5400000 }));
  await assertFails(put('sale_H608', { priceThb: 500000001 }));
  await assertFails(put('other_H608', { titleEn: 'Capri' }));
});

it('materialization creates missing public card records, preserves edits, and refuses guest writes', async () => {
  const ids = ['hkt_trip_sailing', 'hkt_ref_airport'];
  const stored = doc(admin(), 'offerEdits', ids[0]);
  await setDoc(stored, edit({id: ids[0], hidden: true, priceThb: 12345}));
  const before = (await getDoc(stored)).data();
  await assertFails(materializeSiteCards(guest() as never, [ids[1]], 'guestA'));
  const first = await materializeSiteCards(admin() as never, [...ids, ids[1], 'unknown-card'], 'adminA');
  assert.deepEqual(first, {created: 1, existing: 1, skipped: ['unknown-card']});
  assert.deepEqual((await getDoc(stored)).data(), before);
  const created = (await getDoc(doc(anon(), 'offerEdits', ids[1]))).data()!;
  const {id, updatedAt, updatedBy, ...content} = created;
  assert.equal(id, ids[1]);
  assert.equal(updatedBy, 'adminA');
  assert.ok(updatedAt);
  assert.deepEqual(content, siteCardRecord(ids[1]));
  assert.deepEqual(await materializeSiteCards(admin() as never, ids, 'adminA'), {created: 0, existing: 2, skipped: []});
  assert.deepEqual((await getDoc(doc(anon(), 'offerEdits', ids[1]))).data(), created);
  assert.deepEqual(await read(), offering);
});


it('catalogue initialization is admin-only, dormant, create-missing, and idempotent', async () => {
  const sections=dormantCatalogSections();
  assert.equal(sections.length,12);
  assert.ok(sections.some(v=>v.id==='restaurants')&&sections.some(v=>v.id==='auto_rental'));
  const db=admin() as never;
  const current={...sections[0],title:'Custom restaurant taxonomy',commissionRate:0.15,isActive:true,createdAt:Timestamp.now(),updatedAt:Timestamp.now()};
  const customKey=JSON.stringify(['services',0,'cars']);
  const caption={en:'My custom cars',ru:'Мои авто',rank:1,art:''};
  const taxRef=doc(db,'platformRegistries','taxonomies');
  await env.withSecurityRulesDisabled(async ctx=>{
    const d=ctx.firestore();
    await setDoc(doc(d,'catalogVerticals',current.id),current);
    await setDoc(doc(d,'platformRegistries','taxonomies'),{id:'taxonomies',registryType:'taxonomies',updatedAt:Timestamp.now(),payload:{serviceCategories:[{id:'cleaning',labelEn:'My service',labelRu:'Моя услуга'}]}});
    await setDoc(doc(d,'platformRegistries','storefrontLabels'),{id:'storefrontLabels',registryType:'taxonomies',updatedAt:Timestamp.now(),payload:{labels:{[customKey]:caption}}});
  });
  const before=await readCatalogTaxonomy(db,fs,[]);
  assert.equal(before.missingSections.length,11);
  assert.equal(before.missingTaxonomy.length,3);
  assert.ok(!before.hierarchyPresent);
  await assert.rejects(initializeCatalogTaxonomy(guest() as never,fs,[]));
  await assert.rejects(initializeCatalogTaxonomy(anon() as never,fs,[]));
  const after=await initializeCatalogTaxonomy(db,fs,[]);
  assert.deepEqual(after.missingSections,[]);
  assert.deepEqual(after.missingTaxonomy,[]);
  assert.deepEqual(after.missingLabels,[]);
  assert.ok(after.hierarchyPresent);
  const stored=(await getDoc(doc(db,'catalogVerticals',current.id))).data();
  assert.deepEqual(stored,current);
  const vertical=(await getDoc(doc(db,'catalogVerticals','auto_rental'))).data();
  assert.equal(vertical?.isActive,false);
  assert.equal(vertical?.commissionRate,0);
  await assertFails(getDoc(doc(guest(),'catalogVerticals','auto_rental')));
  await assertSucceeds(getDoc(doc(guest(),'catalogVerticals',current.id)));
  const tax=(await getDoc(taxRef)).data()!;
  assert.deepEqual(tax.payload.serviceCategories,[{id:'cleaning',labelEn:'My service',labelRu:'Моя услуга'}]);
  assert.equal(tax.payload.protectionHighlights,undefined);
  const shelfRef=doc(db,'platformRegistries','storefrontLabels');
  const shelf=(await getDoc(shelfRef)).data()!;
  assert.deepEqual(shelf.payload.labels[customKey],caption);
  assert.deepEqual(await initializeCatalogTaxonomy(db,fs,[]),after);
  assert.deepEqual((await getDoc(taxRef)).data(),tax);
  assert.deepEqual((await getDoc(shelfRef)).data(),shelf);
  assert.deepEqual((await getDoc(doc(db,'catalogVerticals','auto_rental'))).data(),vertical);
  assert.equal((await getDoc(doc(db,'platformRegistries','commissions'))).exists(),false);
  assert.equal((await fs.getDocs(fs.collection(db,'catalogOfferings'))).size,1);
  assert.equal((await read()).priceAmount,400);
});

it('verified administrator server import creates, reads back and preserves all 43 without changing offers', async () => {
  const records = inquiryReferenceRecords();
  const sample = records[0];
  const ref = (db: ReturnType<typeof admin>, id: string) => doc(db, 'destinationReferences', id);
  // Existing rules stay unchanged: neither a guest nor an admin client can create typed enquiry snapshots.
  await assertFails(setDoc(ref(guest(), sample.id), sample));
  await assertFails(setDoc(ref(admin(), sample.id), sample));
  await assertFails(setDoc(ref(admin(), sample.id), {...sample, ownerId: 'adminA'}));
  const editRef = doc(admin(), 'offerEdits', sample.id);
  await setDoc(editRef, edit({id: sample.id, hidden: true, priceThb: 12345}));
  const beforeEdit = (await getDoc(editRef)).data();
  const beforeOffering = await read();
  // Inject a verified-actor test double at the same boundary as requireUser.
  // The role check and all Firestore writes/readback are real emulator operations.
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/);
  const adminApp = initializeApp({projectId: 'demo-onestop'}, 'inquiry-materialization-test');
  const serverDb = getFirestore(adminApp);
  await serverDb.doc('admins/inactive').set({active: false});
  const web = express();
  web.use(express.json());
  registerInquiryReferenceImport(web, {db: () => serverDb,
    user: async req => req.get('x-test-verified-uid') ? {uid: req.get('x-test-verified-uid')!} : null,
  });
  const server = web.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port;
  const call = async (uid: string | null, body?: object) => {
    const response = await fetch(origin + '/api/admin/inquiry-references/materialize', {
      method: 'POST',
      headers: {...(uid ? {'x-test-verified-uid': uid} : {}), ...(body ? {'Content-Type': 'application/json'} : {})},
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
    return {status: response.status, result: response.headers.get('content-type')?.includes('json') ? await response.json() : null};
  };
  try {
    assert.equal((await call(null)).status, 401);
    assert.equal((await call('guestA')).status, 403);
    assert.equal((await call('inactive')).status, 403);
    assert.equal((await call('adminA', {records: [{id: sample.id, ownerId: 'malicious'}]})).status, 400);
    assert.equal((await getDocs(collection(admin(), 'destinationReferences'))).size, 0);
    assert.deepEqual(await call('adminA'), {status: 200, result: {created: 43, existing: 0, verified: 43, conflicts: []}});
    assert.equal((await getDocs(collection(admin(), 'destinationReferences'))).size, 43);
    for (const row of records) assert.deepEqual((await getDoc(ref(admin(), row.id))).data(), row);
    await assertFails(getDoc(ref(guest(), sample.id)));
    await assertFails(getDoc(ref(anon(), sample.id)));
    await assertFails(getDocs(collection(guest(), 'destinationReferences')));
    await assertFails(setDoc(ref(admin(), sample.id), {...sample, hidden: true}));
    assert.deepEqual(await call('adminA'), {status: 200, result: {created: 0, existing: 43, verified: 43, conflicts: []}});
    await serverDb.doc('destinationReferences/' + sample.id).set({...sample, hidden: true});
    assert.deepEqual(await call('adminA'), {status: 200, result: {created: 0, existing: 42, verified: 42, conflicts: [sample.id]}});
    assert.equal((await getDoc(ref(admin(), sample.id))).data()!.hidden, true);
    assert.deepEqual((await getDoc(editRef)).data(), beforeEdit);
    assert.deepEqual(await read(), beforeOffering);
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await deleteApp(adminApp);
  }
});
