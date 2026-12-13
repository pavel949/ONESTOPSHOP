// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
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
      [
        'real-estate/new-developments',
        'homes',
        'propertyId',
        'the-title-heritage-bang-tao',
      ],
    ]) {
      await p.goto(base + '/phuket/' + path + '?lang=ru', {
        waitUntil: 'domcontentloaded',
      });
      await p
        .locator('[data-guide=' + section + '] button')
        .first()
        .tap();
      if (section === 'dining') {
        await p
          .getByText('Уточните меню и наличие столиков у нашей команды')
          .waitFor();
        assert.equal(
          await p
            .locator('dialog a:not([href^="https://www.google.com/maps/"])')
            .count(),
          0,
        );
      }
      await p.locator('dialog textarea').last().fill('Synthetic check 76');
      await p
        .getByRole('button', { name: 'Отправить запрос', exact: true })
        .tap();
      await p.getByText(/Запрос отправлен команде/).waitFor();
      const records = await db
        .collection('enquiries')
        .where(field, '==', key)
        .get();
      assert.equal(records.size, 1);
      const row = records.docs[0].data();
      assert.equal(row.userId, uid);
      assert.equal(row.status, 'new');
      assert.match(row.message, /Synthetic check 76/);
      assert.equal(row.targetOwnerId, undefined);
      if (section === 'dining')
        assert.doesNotMatch(row.message, /https?:|tel:|\+66/i);
      console.log('PASS enquiry', section);
    }
  });
} finally {
  await deleteApp(app);
}
