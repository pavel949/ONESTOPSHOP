/** New CMS is server-owned: even delegated staff cannot bypass API authorization with the SDK. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { initializeTestEnvironment, assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
let env: RulesTestEnvironment;
before(async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  assert.match(host || '', /^127\.0\.0\.1:\d+$/);
  env = await initializeTestEnvironment({ projectId: 'demo-onestop', firestore: { host: '127.0.0.1', port: Number(host!.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8') } });
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins', 'lifestyle_privacy_admin'), { active: true });
    await setDoc(doc(db, 'editorGrants', 'lifestyle_privacy_author'), { uid: 'lifestyle_privacy_author', role: 'author', email: 'author@example.test', expiresAt: new Date(Date.now() + 86400000) });
    await setDoc(doc(db, 'lifestyleBooks/phuket/drafts/privacy'), { revision: 1, content: { title: 'Private synthetic fixture' } });
    await setDoc(doc(db, 'lifestyleBooks/phuket/published/privacy'), { revision: 1, content: { title: 'Public API projection fixture' } });
  });
});
after(async () => env?.cleanup());
test('Lifestyle private drafts, media, issues, advertising, revisions and projection cannot be read or overwritten directly by guests or staff', async () => {
  const actors = [env.unauthenticatedContext(), env.authenticatedContext('lifestyle_privacy_author', { email: 'author@example.test', email_verified: true }), env.authenticatedContext('lifestyle_privacy_admin', { email: 'admin@example.test', email_verified: true })];
  for (const actor of actors) {
    for (const path of ['lifestyleBooks/phuket/drafts/privacy', 'lifestyleBooks/phuket/drafts/privacy/revisions/1', 'lifestyleBooks/phuket/published/privacy', 'lifestyleBooks/bali/drafts/privacy', 'lifestyleBooks/phuket/media/privacy', 'lifestyleBooks/phuket/media/privacy/events/rights-approved', 'lifestyleBooks/phuket/mediaLimits/usage', 'lifestyleBooks/phuket/issues/privacy', 'lifestyleBooks/phuket/issues/privacy/revisions/1', 'lifestyleBooks/phuket/publishedIssues/privacy', 'lifestyleBooks/phuket/issueSlugs/ru-private', 'lifestyleBooks/phuket/ads/privacy', 'lifestyleBooks/phuket/eventSources/privacy', 'lifestyleBooks/phuket/eventObservations/privacy', 'lifestyleBooks/phuket/eventSourceRuns/privacy', 'lifestyleBooks/phuket/eventSubmissions/privacy']) {
      await assertFails(getDoc(doc(actor.firestore(), path)));
      await assertFails(setDoc(doc(actor.firestore(), path), { title: 'Bypass attempt' }));
    }
    await assertFails(getDocs(collection(actor.firestore(), 'lifestyleBooks/phuket/drafts')));
  }
});
