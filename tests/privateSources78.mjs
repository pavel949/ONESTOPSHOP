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
    await p.goto(base + '/phuket/services/transfers?lang=ru', {
      waitUntil: 'domcontentloaded',
    });
    await p
      .locator('[data-service-reference=hkt_ref_airport]')
      .getByText('Уточнить условия')
      .tap();
    const form = p.locator('form').filter({ hasText: 'Детали запроса' });
    await form.locator('input[type=text]').nth(1).fill('Synthetic Client');
    await form.locator('input[type=email]').fill(email);
    await form.locator('textarea').fill('Synthetic check 78');
    await form
      .getByRole('button', { name: 'Отправить запрос', exact: true })
      .tap();
    await p.getByText('Запрос отправлен', { exact: true }).first().waitFor();
    const enquiries = await db
      .collection('enquiries')
      .where('serviceId', '==', 'hkt_ref_airport')
      .get();
    assert.equal(enquiries.size, 1);
    const row = enquiries.docs[0].data();
    assert.equal(row.userId, uid);
    assert.equal(row.status, 'new');
    assert.equal(row.targetOwnerId, undefined);
    assert.equal(row.partnerId, undefined);
    console.log('PASS enquiry and attribution');
    await db.collection('admins').doc(uid).set({ active: true });
    await open('destination-config');
    await p.getByText(/Контакты поставщиков Пхукета/).tap();
    const source = {
      id: 'hkt_ref_airport',
      name: 'Synthetic Provider',
      reviewedOn: '2026-12-13',
      source: 'https://example.org/transfer',
      contact: 'help@example.org',
    };
    const upload = async (data) =>
      p
        .locator('details input[type=file]')
        .first()
        .setInputFiles({
          name: 'sources.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(data)),
        });
    await upload([source]);
    await p.getByText('Добавлено 1 · Всего 1').waitFor();
    await p.getByText(source.contact, { exact: true }).waitFor();
    await upload([{ ...source, name: 'Changed' }]);
    await p.getByText('Добавлено 0 · Всего 1').waitFor();
    assert.deepEqual(
      (
        await db.collection('privateServiceSources').doc(source.id).get()
      ).data(),
      source,
    );
    console.log('PASS private import and duplicate protection');
  });
} finally {
  await deleteApp(app);
}
