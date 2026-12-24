// Dedicated demo-onestop emulator. No browser access to external hosts.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
import { consoleMenu } from './consoleMenu.mjs';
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
  batch.set(db.doc('admins/' + uid), { uid });
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  await batch.commit();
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
    const btn = (name) => p.getByRole('button', { name, exact: true });
    const menu = consoleMenu(p);
    const consoleTab = async (value) => {
      await open('consoles&role=admin');
      await menu
        .option('developers')
        .waitFor({ state: 'attached' });
      await menu.selectOption(value);
    };
    await consoleTab('verticals');
    await p.getByText('Демокаталог', { exact: true }).tap();
    await p.locator('input[name=demo-ru]').fill('Компакт QA');
    await btn('Сохранить пример').tap();
    await p.getByText('Сохранено', { exact: true }).first().waitFor();
    assert.equal(
      (await db.doc('platformRegistries/demoShowcase').get()).data().payload
        .offers.p00.ru,
      'Компакт QA',
    );
    await open('services&demo=1');
    await p.getByText('Компакт QA', { exact: true }).waitFor();
    await p.getByText('Вернуться к предложениям поставщиков').tap();
    await p.getByText('Посмотреть демокаталог').waitFor();
    assert.equal(await p.getByText('Компакт QA', { exact: true }).count(), 0);
    console.log('PASS demo override and exit');
  });
} finally {
  await deleteApp(app);
}
