import { test, before, after } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  doc,
  collection,
  getDocs,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
let env: RulesTestEnvironment;
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host?.startsWith('127.0.0.1:')) throw Error('Local emulator required');
  env = await initializeTestEnvironment({
    projectId: 'demo-onestop',
    firestore: {
      host: '127.0.0.1',
      port: Number(host.split(':')[1]),
      rules: readFileSync('firestore.rules', 'utf8'),
    },
  });
  await env.withSecurityRulesDisabled(async (c) =>
    setDoc(doc(c.firestore(), 'admins', 'boss'), { active: true }),
  );
});
after(async () => env?.cleanup());
function actor(uid: string, verified = true, email = uid + '@example.org') {
  return env
    .authenticatedContext(uid, { email, email_verified: verified })
    .firestore();
}
const request = 'editorRequests/author',
  grant = 'editorGrants/author',
  draft = 'guideBooks/phuket/drafts/check',
  live = 'guideBooks/phuket/published/check';
const submit = () =>
  setDoc(doc(actor('author'), request), {
    email: 'author@example.org',
    requestedAt: serverTimestamp(),
  });
function decide(
  role: string,
  eventId: string,
  days = 30,
  uid = 'boss',
  audit = true,
) {
  const db = actor(uid),
    batch = writeBatch(db);
  const data = {
    uid: 'author',
    role,
    email: 'author@example.org',
    actor: uid,
    eventId,
    changedAt: serverTimestamp(),
    expiresAt:
      role === 'revoked'
        ? serverTimestamp()
        : new Date(Date.now() + 86400000 * days),
  };
  batch.set(doc(db, grant), data);
  if (audit) batch.set(doc(db, 'editorEvents', eventId), data);
  if (role !== 'revoked') batch.delete(doc(db, request));
  return batch.commit();
}
const guide = {
  hidden: false,
  published: serverTimestamp(),
  updated: serverTimestamp(),
  content: {
    title: 'Local',
    body: 'Text',
    topic: 'School',
    area: 'Local',
    kind: 'Info',
    services: '',
    review: '2027-01-01',
    source: '',
    image: '',
    video: '',
  },
};
test('Requests require self and verified email. Grants require admin, matching request, duration and append-only audit', async () => {
  await assertFails(
    setDoc(doc(actor('author', false), request), {
      email: 'author@example.org',
      requestedAt: serverTimestamp(),
    }),
  );
  await assertFails(
    setDoc(doc(actor('author'), request), {
      email: 'other@example.org',
      requestedAt: serverTimestamp(),
    }),
  );
  await assertFails(decide('author', 'first'));
  await assertSucceeds(submit());
  await assertFails(decide('author', 'own', 30, 'author'));
  await assertFails(decide('admin', 'elevate'));
  await assertFails(decide('publisher', 'long', 120));
  await assertFails(decide('author', 'no-log', 30, 'boss', false));
  await assertSucceeds(decide('author', 'first'));
  await assertFails(deleteDoc(doc(actor('boss'), 'editorEvents', 'first')));
  await assertFails(decide('publisher', 'no-request'));
});
test('Author can only collaborate on Phuket drafts. Publisher can publish. Revocation removes access', async () => {
  await assertSucceeds(submit());
  await assertSucceeds(decide('author', 'fixture'));
  const db = actor('author');
  await assertSucceeds(setDoc(doc(db, draft), guide));
  await assertSucceeds(getDocs(collection(db, 'guideBooks/phuket/drafts')));
  await assertFails(setDoc(doc(db, live), guide));
  await assertFails(deleteDoc(doc(db, draft)));
  await assertFails(setDoc(doc(db, 'guideBooks/other/drafts/check'), guide));
  await assertFails(
    getDoc(doc(actor('author', true, 'changed@example.org'), draft)),
  );
  await assertFails(getDoc(doc(actor('author', false), draft)));
  for (const path of [
    'users/client/private/profile',
    'bookings/other',
    'privateServiceSources/check',
    'editorEvents/first',
    'admins/boss',
  ])
    await assertFails(getDoc(doc(db, path)));
  await assertSucceeds(submit());
  await assertSucceeds(decide('publisher', 'second'));
  const publish = writeBatch(db);
  publish.set(doc(db, live), guide);
  publish.delete(doc(db, draft));
  await assertSucceeds(publish.commit());
  await assertFails(decide('revoked', 'fixture'));
  await assertSucceeds(decide('revoked', 'third'));
  await assertFails(setDoc(doc(db, draft), guide));
  await assertFails(getDoc(doc(db, draft)));
  await assertSucceeds(getDoc(doc(db, live)));
});

test('Expired editorial grant stops author access on the server', async () => {
  await env.withSecurityRulesDisabled(async (c) =>
    setDoc(doc(c.firestore(), 'editorGrants', 'expired'), {
      role: 'publisher',
      email: 'expired@example.org',
      expiresAt: new Date(0),
    }),
  );
  await assertFails(getDoc(doc(actor('expired'), draft)));
  await assertFails(setDoc(doc(actor('expired'), draft), guide));
});
test('Next actions are private even across admin diaries',async()=>{
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'admins','secondBoss'),{active:true}))
 const path='workDiaries/boss/nextActions/customer'
 const task={action:'Review contract',due:'2026-12-20',updatedAt:serverTimestamp()}
 await assertSucceeds(setDoc(doc(actor('boss'),path),task))
 await assertFails(getDoc(doc(actor('secondBoss'),path)))
 await assertFails(getDoc(doc(actor('customer'),path)))
 await assertFails(setDoc(doc(actor('customer'),'workDiaries/customer/nextActions/customer'),task))
 await assertSucceeds(deleteDoc(doc(actor('boss'),path)))
})
test('Portfolio tags require a real listing in the given destination, preserve payee isolation',async()=>{
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'stays','deskAsset'),{destinationId:'phuket'}))
 const path='portfolioAssignments/stays_deskAsset'
 const change={assetId:'deskAsset',source:'stays',mode:'managed',destinationId:'phuket',updatedAt:serverTimestamp(),updatedBy:'boss'}
 const ref=doc(actor('boss'),path)
 await assertSucceeds(setDoc(ref,change))
 await assertFails(setDoc(ref,{...change,recipient:'other'}))
 await assertFails(setDoc(ref,{...change,destinationId:'other'}))
 await assertFails(setDoc(doc(actor('boss'),'portfolioAssignments/stays_unknown'),{...change,assetId:'unknown'}))
 await assertFails(setDoc(doc(actor('author'),path),{...change,updatedBy:'author'}))
 await assertFails(getDoc(doc(actor('author'),path)))
})
