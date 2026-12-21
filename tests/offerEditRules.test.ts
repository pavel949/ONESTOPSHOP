// Emulator test: admin edits to bundled cards and stored listings.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, it } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { listingForm, listingPatch } from '../src/domain/offerEdits';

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

it('the admin listing patch passes the catalog validator; a guest cannot apply it', async () => {
  const form = { ...listingForm('catalogOfferings', offering), price: '450', titleRu: 'Закат под парусом', approvalStatus: 'rejected' as const };
  const { patch, errors } = listingPatch('catalogOfferings', form);
  if (errors.length) throw new Error(errors.join(','));
  await assertFails(updateDoc(doc(guest(), 'catalogOfferings', 'off_1'), { ...patch, updatedAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(admin(), 'catalogOfferings', 'off_1'), { ...patch, updatedAt: serverTimestamp() }));
});
