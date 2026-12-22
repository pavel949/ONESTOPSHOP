import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { readFileSync } from 'node:fs';

let env;
const base = {
  id: 'samui', name: 'Koh Samui', country: 'Thailand', currencyCode: 'THB', currencySymbol: '฿',
  visas: [], ownershipRules: [], paymentMethods: [], neighborhoods: [], pointsOfInterest: [],
  languages: ['English'], partners: {},
};
const keys = ['id','name','country','currencyCode','currencySymbol','visas','ownershipRules','paymentMethods',
  'neighborhoods','pointsOfInterest','languages','localizationKeys','partners','entrySchema','updatedAt'];
const doc0 = (extra = {}) => ({
  ...base, partners: [], localizationKeys: { taxLabel: 'Review', taxRate: 0, disclaimerText: '' },
  entrySchema: 2, updatedAt: serverTimestamp(), ...extra,
});

before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || '', /^127\.0\.0\.1:\d+$/);
  env = await initializeTestEnvironment({
    projectId: 'demo-destination-registry',
    firestore: { host: '127.0.0.1', port: Number(host.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'admins/operator'), { active: true });
  });
});
after(async () => { await env?.cleanup(); });

const admin = () => env.authenticatedContext('operator', { email_verified: true, email: 'operator@example.test' }).firestore();
const guest = () => env.unauthenticatedContext().firestore();

test('admin can publish a destination with a public flag and IANA timezone; guests can read it', async () => {
  const db = admin();
  await assertSucceeds(setDoc(doc(db, 'destinations/samui'), doc0({ public: true, timeZone: 'Asia/Bangkok' })));
  const saved = (await getDoc(doc(guest(), 'destinations/samui'))).data();
  assert.equal(saved.public, true);
  assert.equal(saved.timeZone, 'Asia/Bangkok');
  assert.ok(keys.every(k => k in saved));
});
test('an invalid timezone, a non-boolean public flag or unknown fields are rejected', async () => {
  const db = admin();
  await assertFails(setDoc(doc(db, 'destinations/bad1'), doc0({ timeZone: '../etc/passwd' })));
  await assertFails(setDoc(doc(db, 'destinations/bad2'), doc0({ timeZone: 'Not/AZone!' })));
  await assertFails(setDoc(doc(db, 'destinations/bad3'), doc0({ public: 'yes' })));
  await assertFails(setDoc(doc(db, 'destinations/bad4'), doc0({ visibility: 'public' })));
});
test('guests and non-admins cannot publish or edit destinations', async () => {
  await assertFails(setDoc(doc(guest(), 'destinations/guest'), doc0({ public: true })));
  const user = env.authenticatedContext('user', { email_verified: true, email: 'u@example.test' }).firestore();
  await assertFails(setDoc(doc(user, 'destinations/user'), doc0({ public: true })));
});
test('writers without the public-entry marker (older editors that copied rates) are refused', async () => {
  const db = admin();
  const partner = { id: 'p1', name: 'Legal desk', category: 'legal', slaResponseMin: 30 };
  const payment = { id: 'card', name: 'Card', type: 'card', provider: 'Stripe', settlementTime: 'T+2', escrowSla: '' };
  // A full-size destination still fits the rules' expression budget.
  await assertSucceeds(setDoc(doc(db, 'destinations/terms-ok'), doc0({ id: 'terms-ok',
    partners: Array.from({ length: 30 }, (_, i) => ({ ...partner, id: 'p' + i })),
    paymentMethods: Array.from({ length: 15 }, (_, i) => ({ ...payment, id: 'm' + i })) })));
  const legacy = doc0({ id: 'terms-old', partners: [{ ...partner, commissionRate: 0.12 }] });
  delete legacy.entrySchema;
  await assertFails(setDoc(doc(db, 'destinations/terms-old'), legacy));
  await assertFails(setDoc(doc(db, 'destinations/terms-v1'), doc0({ id: 'terms-v1', entrySchema: 1 })));
  // Updating a stored destination with an old client is refused too.
  const stored = (await getDoc(doc(db, 'destinations/terms-ok'))).data();
  delete stored.entrySchema;
  await assertFails(setDoc(doc(db, 'destinations/terms-ok'), { ...stored, updatedAt: serverTimestamp() }));
});
