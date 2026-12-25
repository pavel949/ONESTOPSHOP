// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { placesApi } from './placesApi.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app);
  const email = 'qa' + Date.now() + '@example.test',
    password = crypto.randomUUID();
  const { uid } = await getAuth(app).createUser({
    email,
    password,
    emailVerified: true,
  });
  const api = await placesApi({ db, auth: getAuth(app) });
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(18000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('pageerror', e.name);
    });
    const open = async (tab) => {
      await p.goto(base + '/?lang=ru&tab=' + tab, {
        waitUntil: 'domcontentloaded',
      });
      await p.locator('header button').first().waitFor({ timeout: 40000 });
    };
    await open('home');
    const login = async (email) =>
      p.evaluate(
        async ({ email, password }) => {
          const sdk = await import('/src/firebase.ts');
          if (sdk.auth.emulatorConfig?.port !== 9595)
            throw Error('Expected local emulator');
          await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
        },
        { email, password },
      );
    await login(email);
    for (const [path, section, field, key] of [
      ['services/flowers', 'flowers', 'serviceId', 'flowers-sensational-love'],
      [
        'experiences/restaurants',
        'dining',
        'serviceId',
        'dining-catch-beach-club',
      ],
      // Project cards now open a dedicated page, covered by managedJourney.cjs.
    ]) {
      await p.goto(base + '/phuket/' + path + '?lang=ru', {
        waitUntil: 'domcontentloaded',
      });
      if(section==='dining'){
        // A table opens the one request form and ends on the guest's own request page.
        await p.locator('main article').filter({hasText:'Catch Beach Club'}).getByRole('button',{name:'Запросить стол'}).first().tap()
        const form=p.locator('[data-place-request=table]')
        await form.getByRole('radio').nth(1).check()
        await form.locator('input[type=time]').fill('18:00')
        await form.locator('textarea').fill('Synthetic check 76')
        await form.getByRole('button',{name:'Запросить стол'}).tap()
        await p.waitForURL(/\/r\/[\w-]{32}/)
        const saved=await db.collection('enquiries').where(field,'==',key).get()
        assert.equal(saved.size,1)
        const row=saved.docs[0].data()
        assert.equal(row.userId,uid)
        assert.equal(row.status,'new')
        assert.match(row.message,/Synthetic check 76/)
        assert.equal(row.targetOwnerId,undefined)
        assert.doesNotMatch(row.message,/https?:|tel:|\+66/i)
        console.log('PASS enquiry',section)
        continue
      }
      await p
        .locator('[data-guide=' + section + '] button[data-offer-card]')
        .first()
        .tap();
      const panel=p.locator('dialog[open]').last()
      await panel.locator('input[type=date]').first().fill('2032-04-02')
      if(section==='flowers')await panel.locator('fieldset input[maxlength]').first().fill('Kamala')
      assert.equal(await panel.locator('a[href^="tel:"]').count(),0)
      await p.locator('dialog textarea').last().fill('Synthetic check 76');
      await p
        .getByRole('button', { name: 'Запросить цену с доставкой', exact: true })
        .tap();
      await p.getByText(/Запрос отправлен команде/).waitFor();
      const records = await db
        .collection('enquiries')
        .where(field, '==', key)
        .get();
      assert.equal(records.size, 1);
      const threadLink = p.locator('dialog a[href*="thread="]').first();
      await threadLink.waitFor();
      const target = new URL(await threadLink.getAttribute('href'), p.url());
      assert.equal(target.searchParams.get('thread'),records.docs[0].id);
      const row = records.docs[0].data();
      assert.equal(row.userId, uid);
      assert.equal(row.status, 'new');
      assert.match(row.message, /Synthetic check 76/);
      assert.equal(row.targetOwnerId, undefined);
      console.log('PASS enquiry', section);
    }
  }, undefined, { placesPort: api.port });
  await api.close();
} finally {
  await deleteApp(app);
}
