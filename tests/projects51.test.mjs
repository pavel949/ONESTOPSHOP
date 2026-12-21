// SDK acceptance against a loopback demo emulator. Inject only the client per role.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, setDoc, updateDoc, deleteDoc, writeBatch, getDocFromServer, serverTimestamp } from 'firebase/firestore';

const seed = randomUUID().slice(0, 8);
const pid = 'project_' + seed, ownerId = 'owner_' + seed, aid = 'admin_' + seed;
const bid = 'buyer_' + seed, date = '2026-12-01', destinationId = 'demo_' + seed;
const phase = { id: 'phase', name: 'Phase A', order: 1, constructionStage: 'foundation' };
const building = { id: 'block', name: 'Block B', phaseId: phase.id, floors: 5 };
const stamps = () => ({ createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
let env, admin, owner, buyer, other, guest;
before(async () => {
  const target = process.env.FIRESTORE_EMULATOR_HOST || '';
  assert.match(target, /^(127\.0\.0\.1|localhost):\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop', firestore: { host: '127.0.0.1', port: Number(target.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins', aid), { uid: aid, active: true });
    for (const id of [pid, pid + '_2', pid + '_pages']) {
      await setDoc(doc(db, 'properties', id), { id, title: 'Demo', approvalStatus: 'approved', ownerId, destinationId });
    }
  });
  const compiled = await build({
    stdin: { resolveDir: process.cwd(), contents: `
      export * from './src/services/projectChain';
      export * from './src/services/propertyStructure';
      export { fetchImportHolds } from './src/services/unitImport';
      export { buildDealBody } from './src/domain/deals';
      export { bind } from './src/firebase';` },
    write: false, format: 'esm', platform: 'node', bundle: true, plugins: [{
      name: 'local-clients',
      setup(b) {
        b.onResolve({ filter: /^firebase\/firestore$/ }, () => ({ path: import.meta.resolve('firebase/firestore'), external: true }));
        b.onLoad({ filter: /[/\\]src[/\\]firebase(Errors)?\.ts$/ }, () => ({ contents: `
          export let db;
          export const auth = null, OperationType = {};
          export function isBootstrappedAdmin(){return false}
          export function bind(store){db = store}
          export function handleFirestoreError(e){throw e}
        ` }));
      },
    }],
  });
  const url = 'data:text/javascript;base64,' + Buffer.from(compiled.outputFiles[0].text + '\n//# sourceURL=project-services.mjs').toString('base64');
  async function role(uid) {
    const db = (uid ? env.authenticatedContext(uid, { email: uid + '@example.test', email_verified: true }) : env.unauthenticatedContext()).firestore();
    const api = await import(url + '#' + randomUUID());
    api.bind(db);
    return { db, ...api };
  }
  [admin, owner, buyer, other, guest] = await Promise.all([aid, ownerId, bid, 'other_' + seed, null].map(role));
});
after(async () => env?.cleanup());
const denied = promise => assert.rejects(promise, { code: 'permission-denied' });
const get = async (...path) => (await getDocFromServer(doc(admin.db, ...path))).data();
async function newDeal(unitId, projectId = pid) {
  const deal = buyer.buildDealBody('deal_' + seed + '_' + unitId, {
    projectId, unitId, userId: bid, ownerId, destinationId, dealMode: 'buy_resale', projectTitle: 'Demo',
    clientName: 'Fixture', clientEmail: 'demo@example.test', budgetUsd: 65000,
  }, new Date().toISOString());
  await setDoc(doc(buyer.db, 'deals', deal.id), { ...deal, ...stamps() });
  return deal;
}
async function stage(method, rows, id = pid) {
  const batch = writeBatch(owner.db);
  await owner[method](batch, id, ownerId, rows);
  await batch.commit();
}
const target = { propertyId: pid, ownerId };
const post = { audience: 'public', date, title: 'Synthetic report', kind: 'news' };
const file = { audience: 'public', title: 'Demo', docType: 'brochure', url: 'https://example.test/sample.pdf' };

test('146–148 developer admin CRUD, guest publication and destination scope', async () => {
  const data = { id: 'dev_' + seed, destinationId, name: 'Demo developer', status: 'draft' };
  await denied(owner.saveDeveloper(data, true));
  await admin.saveDeveloper(data, true);
  assert.equal((await guest.fetchDevelopers(false, destinationId)).length, 0);
  const before = (await admin.fetchDevelopers(true, destinationId))[0];
  await admin.saveDeveloper({ ...data, status: 'published' }, false);
  const visible = await guest.fetchDevelopers(false, destinationId);
  assert.equal(visible.length, 1);
  assert.ok(visible[0].createdAt.isEqual(before.createdAt));
  assert.equal((await guest.fetchDevelopers(false, 'other')).length, 0);
  await denied(buyer.deleteDeveloper(data.id));
  await admin.deleteDeveloper(data.id);
  assert.equal((await admin.fetchDevelopers(true, destinationId)).length, 0);
});
test('149–151,162–163 public news, private posts, phase move, atomic failure and deletion', async () => {
  assert.equal((await guest.fetchProjectById(pid)).ownerId, ownerId);
  await stage('stageStructure', { phases: [phase], buildings: [building] });
  const posts = await owner.addProjectPost([target, { ...target, propertyId: pid + '_2' }], post);
  assert.ok(posts[0].batchId && posts[0].batchId === posts[1].batchId);
  const [privatePost] = await owner.addProjectPost([target], { ...post, audience: 'owners', kind: 'progress', stage: 'structure', phaseId: phase.id },
    { propertyId: pid, phaseId: phase.id, stage: 'structure' });
  assert.equal((await guest.fetchPropertyStructure(pid)).phases[0].constructionStage, 'structure');
  assert.deepEqual((await guest.fetchProjectUpdates(pid)).map(row => row.id), [posts[0].id]);
  await denied(guest.fetchProjectUpdates(pid, true));
  await denied(other.deleteProjectUpdate(pid, privatePost.id));
  await assert.rejects(owner.addProjectPost([target], post, { propertyId: pid, phaseId: 'absent', stage: 'structure' }));
  assert.equal((await admin.fetchProjectUpdates(pid, true)).length, 2);
  await owner.deleteProjectUpdate(pid, posts[0].id);
  assert.equal((await guest.fetchProjectUpdates(pid)).length, 0);
  assert.equal((await guest.fetchProjectUpdates(pid + '_2')).length, 1);
});
test('152–157,247 contract opens private project materials, active holds persist to handover', async () => {
  const publicDoc = await owner.addProjectDocument(pid, ownerId, file);
  const privateDoc = await owner.addProjectDocument(pid, ownerId, { ...file, audience: 'owners', docType: 'report' });
  await assert.rejects(owner.addProjectDocument(pid, ownerId, { ...file, url: 'http://example.test' }), /https/);
  const original = await newDeal('lifecycle');
  assert.equal(await buyer.fetchIsProjectOwner(pid, bid), false);
  await denied(buyer.fetchProjectDocuments(pid, true));
  await denied(buyer.moveDeal(original, 'reserved', bid));
  assert.deepEqual((await buyer.fetchProjectDocuments(pid)).map(d => d.id), [publicDoc.id]);
  assert.equal((await buyer.fetchDeals(bid, false)).some(d => d.id === original.id), true);
  await denied(other.fetchDeals(bid, false));
  let deal = original;
  for (const stage of ['viewing', 'reserved', 'contract', 'paying', 'handover', 'closed']) {
    deal = await admin.moveDeal(deal, stage, aid, stage === 'reserved' ? 60000 : undefined);
    const current = (await admin.fetchDeals(aid, true)).find(d => d.id === original.id);
    assert.deepEqual(current.stageHistory, deal.stageHistory);
    assert.equal((await admin.fetchImportHolds(pid)).has(deal.unitId), ['reserved', 'contract', 'paying', 'handover'].includes(stage));
    assert.equal(await buyer.fetchIsProjectOwner(pid, bid), !['viewing', 'reserved'].includes(stage));
  }
  assert.equal((await buyer.fetchProjectDocuments(pid, true)).length, 2);
  assert.ok((await buyer.fetchProjectUpdates(pid, true)).some(p => p.audience === 'owners'));
  await denied(other.fetchProjectDocuments(pid, true));
  await denied(buyer.deleteProjectDocument(pid, privateDoc.id));
  await owner.deleteProjectDocument(pid, privateDoc.id);
  assert.equal((await buyer.fetchProjectDocuments(pid, true)).length, 1);
  await assert.rejects(admin.moveDeal(deal, 'lost', aid));
  await denied(other.fetchImportHolds(pid));
});
test('158–161 deal room tasks, payment record and documents are scoped to buyer', async () => {
  const deal = await newDeal('room');
  for (const kind of ['meeting', 'document', 'handover', 'note', 'payment']) {
    const data = { kind, title: 'Demo', date, url: file.url, amountUsd: 800 };
    const entry = await owner.addDealEntry(deal, data);
    assert.equal((await buyer.fetchDealEntries(deal.id, bid, false))[0].kind, kind);
    await denied(other.fetchDealEntries(deal.id, bid, false));
    if (kind === 'payment' || kind === 'handover') {
      const status = kind === 'payment' ? 'paid' : 'done';
      await denied(buyer.setDealEntryStatus(entry, status));
      await admin.setDealEntryStatus(entry, status);
      assert.equal((await get('deals', deal.id, 'entries', entry.id)).status, status);
    }
    // Use the current version so the permission check, not the stale-state guard, decides this operation.
    const current = (await buyer.fetchDealEntries(deal.id, bid, false)).find(e => e.id === entry.id);
    if (kind === 'payment') {
      await denied(deleteDoc(doc(buyer.db, 'deals', deal.id, 'entries', entry.id)));
      await assert.rejects(owner.deleteDealEntry(current), /Confirmed payments/);
      assert.equal((await admin.fetchDealEntries(deal.id, aid, true))[0].status, 'paid');
      continue;
    }
    await denied(buyer.deleteDealEntry(current));
    await owner.deleteDealEntry(current);
    assert.equal((await admin.fetchDealEntries(deal.id, aid, true)).length, 0);
  }
  await assert.rejects(admin.addDealEntry(deal, { kind: 'payment', title: 'Demo', date, amountUsd: 0 }));
});
const unit = { name: 'Demo', floor: 1, bedrooms: 2, bathrooms: 1, areaSqm: 45 };
const offers = [{ mode: 'sale', kind: 'resale', price: 60000, tenures: ['freehold'] }];
test('164–166 studio resale and paged bulk inventory survive re-import', async () => {
  const resale = { ...unit, typeId: 'studio', unitCode: 'A1', extras: { kind: 'layout', offers } };
  await stage('stageResaleUnits', [resale]);
  const drafts = Array.from({ length: 401 }, (_, i) => ({ ...unit, offers, unitCode: 'B' + i, id: 'u_' + i }));
  const progress = [];
  assert.deepEqual(await owner.writeBulkUnits(pid, ownerId, drafts, (n, total) => progress.push([n, total])), { created: 401, skipped: 0 });
  assert.deepEqual(progress, [[400, 401], [401, 401]]);
  assert.deepEqual(await owner.writeBulkUnits(pid, ownerId, drafts), { created: 0, skipped: 401 });
  assert.equal((await guest.fetchPropertyStructure(pid)).units.length, 402);
  await stage('stageResaleUnits', []);
  const after = await guest.fetchPropertyStructure(pid);
  assert.equal(after.units.length, 401);
  assert.ok(after.units.every(u => u.id.startsWith('u_')));
});

test('157 stale CRM screen cannot roll a contract back to viewing or replace the agreed price', async () => {
  const initial = await newDeal('revision');
  await admin.moveDeal(initial, 'contract', aid, 50000);
  await assert.rejects(owner.moveDeal(initial, 'viewing', ownerId, 47000), /stale/);
  const saved = await get('deals', initial.id);
  assert.equal(saved.stage, 'contract');
  assert.equal(saved.agreedPriceUsd, 50000);
  assert.deepEqual(saved.stageHistory.map(e => e.stage), ['inquiry', 'contract']);
});
test('160–161 stale due snapshot cannot delete a payment just marked paid', async () => {
  const deal = await newDeal('revisionPayment');
  const entry = await admin.addDealEntry(deal, { title: 'Demo', kind: 'payment', amountUsd: 140, date });
  await owner.setDealEntryStatus(entry, 'paid');
  await assert.rejects(admin.setDealEntryStatus(entry, 'due'), /stale/);
  await assert.rejects(admin.deleteDealEntry(entry), /stale/);
  assert.equal((await get('deals', deal.id, 'entries', entry.id)).status, 'paid');
});
test('163 removing a phase and clearing quota leaves no stale building reference', async () => {
  const id = pid + '_2';
  await stage('stageStructure', { phases: [phase], buildings: [{ ...building, foreignQuota: { totalSqm: 100, foreignSqm: 10 } }] }, id);
  await stage('stageStructure', { phases: [], buildings: [{ id: 'block', name: 'Block B' }] }, id);
  const structure = await guest.fetchPropertyStructure(id);
  assert.equal(structure.phases.length, 0);
  assert.equal(structure.buildings[0].phaseId, undefined);
  assert.equal(structure.buildings[0].foreignQuota, undefined);
});
test('146,149,152,156,158,247 no truncation at historical read limits', async () => {
  const id = pid + '_pages';
  const template = await newDeal('pages', id);
  const first = await get('deals', template.id);
  const dest = 'pages_' + seed;
  const ops = [];
  const push = (path, data) => ops.push({ path, data: { ...data, id: path.at(-1), ...stamps() } });
  for (let i = 0; i <= 300; i++) {
    const key = 'extra_' + seed + '_' + String(i).padStart(4, '0');
    if (i <= 200) push(['developers', key], { name: 'Page', status: 'published', destinationId: dest });
    if (i <= 150) push(['properties', id, 'updates', key], { ...post, propertyId: id, ownerId });
    if (i <= 100) push(['properties', id, 'documents', key], { ...file, propertyId: id, ownerId });
    push(['deals', key], { ...first, unitId: key, stage: i === 300 ? 'reserved' : 'inquiry' });
    push(['deals', template.id, 'entries', key], { dealId: template.id, userId: bid, ownerId, projectId: id, kind: 'note', date, title: 'Page' });
  }
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    for (let i = 0; i < ops.length; i += 300) {
      const batch = writeBatch(db);
      for (const {path, data} of ops.slice(i, i + 300)) batch.set(doc(db, ...path), data);
      await batch.commit();
    }
  });
  assert.deepEqual([...await admin.fetchImportHolds(id)], ['extra_' + seed + '_0300']);
  const count = rows => rows.filter(r => r.projectId === id).length;
  assert.deepEqual([
    (await guest.fetchDevelopers(false, dest)).length,
    (await guest.fetchProjectUpdates(id)).length,
    (await guest.fetchProjectDocuments(id)).length,
    count(await buyer.fetchDeals(bid, false)), count(await admin.fetchDeals(aid, true)),
    (await buyer.fetchDealEntries(template.id, bid, false)).length,
  ], [201, 151, 101, 302, 302, 301]);
});

test('157 concurrent decisions preserve the winning history and price together', async () => {
  const original = await newDeal('concurrent');
  const decisions = await Promise.allSettled([
    owner.moveDeal(original, 'viewing', ownerId, 61000),
    admin.moveDeal(original, 'reserved', aid, 62000),
  ]);
  const successful = decisions.filter(d => d.status === 'fulfilled');
  assert.equal(successful.length, 1);
  assert.match(decisions.find(d => d.status === 'rejected').reason.message, /stale/);
  const row = await get('deals', original.id);
  assert.deepEqual(row.stageHistory, successful[0].value.stageHistory);
  assert.equal(row.agreedPriceUsd, successful[0].value.agreedPriceUsd);
});

test('160–161 confirmed payment is immutable for admin and owner in SDK and rules', async () => {
  const deal = await newDeal('confirmed');
  const input = { title: 'Payment schedule', kind: 'payment', amountUsd: 900, date };
  const draft = await owner.addDealEntry(deal, input);
  await owner.deleteDealEntry(draft);
  assert.deepEqual(await buyer.fetchDealEntries(deal.id, bid, false), []);
  const payment = await owner.addDealEntry(deal, input);
  const confirmed = await admin.setDealEntryStatus(payment, 'paid');
  const path = ['deals', deal.id, 'entries', payment.id];
  const before = await get(...path);
  for (const actor of [admin, owner]) {
    await assert.rejects(actor.setDealEntryStatus(confirmed, 'due'), /Confirmed payments/);
    await assert.rejects(actor.deleteDealEntry(confirmed), /Confirmed payments/);
    const ref = doc(actor.db, ...path);
    await denied(updateDoc(ref, { status: 'due', updatedAt: serverTimestamp() }));
    await denied(updateDoc(ref, { amountUsd: 901, updatedAt: serverTimestamp() }));
    await denied(deleteDoc(ref));
    assert.deepEqual(await get(...path), before);
  }
  assert.equal((await buyer.fetchDealEntries(deal.id, bid, false))[0].status, 'paid');
});
