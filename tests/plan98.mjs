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
  const batch = db.batch(),
    destinationId = 'phuket';
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  await batch.commit();
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(45000);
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
    await open('services');
    const cards = p.locator('[data-service-reference]');
    await p.getByRole('button',{name:/Показать ещё.*Осталось/}).last().tap();
    for (let n = 0; n < 4; n++)
      await cards.nth(n).locator('button[aria-pressed]').first().tap();
    await p.getByLabel('Открыть план поездки', { exact: true }).first().tap();
    const panel = p.locator('.trip-drawer');
    const checks = panel.getByRole('checkbox');
    await checks.nth(3).waitFor();
    const titles = [];
    for (let i = 0; i < 3; i++) {
      await checks.nth(i).check();
      titles.push(await checks.nth(i).locator('..').innerText());
    }
    assert.ok(await checks.nth(3).isDisabled());
    await panel.locator('summary').click();
    await panel.locator('textarea').fill('QA trip selection');
    await panel
      .getByRole('button', { name: 'Отправить заявку на подбор' })
      .tap();
    await panel.getByText(/Заявка на подбор отправлена/).waitFor();
    const rows = await db
      .collection('enquiries')
      .where('userId', '==', uid)
      .get();
    assert.equal(rows.size, 1);
    const request = rows.docs[0];
    assert.equal(request.get('destinationId'), destinationId);
    const message = request.get('messages')[0].text;
    for (const title of titles)
      assert.ok(message.includes(title.trim().slice(0, 120)));
    assert.ok(message.includes('QA trip selection'));
    console.log(
      'PASS 3 saved offers, limit, one enquiry, persisted titles and message',
    );
  });
} finally {
  await deleteApp(app);
}
