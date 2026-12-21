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
  'neighborhoods','pointsOfInterest','languages','localizationKeys','partners','updatedAt'];
const doc0 = (extra = {}) => ({
  ...base, partners: [], localizationKeys: { taxLabel: 'Review', taxRate: 0, disclaimerText: '' },
  updatedAt: serverTimestamp(), ...extra,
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
