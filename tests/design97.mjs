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
  const batch = db.batch();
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
    await open('crm-profile');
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
    const shot = async (name, width) => {
      await p.setViewportSize({ width, height: 850 });
      await p.waitForTimeout(600);
      await p.screenshot({ path: '/tmp/oss97-' + name + width + '.png' });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        name + width,
      );
    };
    await p
      .getByRole('heading', { name: 'Войдите в личный кабинет' })
      .waitFor();
    for (const w of [360, 1440]) await shot('guest', w);
    await login(email);
    await open('crm-profile');
    const nav = p.getByRole('navigation', { name: 'Разделы кабинета' });
    await nav.waitFor();
    for (const w of [360, 390, 768, 1440]) await shot('account', w);
    for (const name of [/Профиль/, /Избранное/, /Сообщения/, /Моя поездка/]) {
      const button = nav.getByRole('button', { name });
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
    }
    await db.doc('admins/' + uid).set({ active: true });
    await open('consoles&role=admin');
    const field = p.getByRole('searchbox', { name: 'Поиск раздела' });
    await field.fill('zzzz');
    await p.getByText(/Раздел не найден/).waitFor();
    await field.fill('Расходы');
    await p
      .getByRole('navigation', { name: 'Навигация по операциям' })
      .getByRole('button', { name: 'Расходы' })
      .click();
    assert.equal(await field.inputValue(), '');
    await shot('admin', 1440);
    await shot('admin', 360);
    assert.equal(
      await consoleMenu(p).inputValue(),
      'costs',
    );
    console.log('PASS account navigation and operations search');
  });
} finally {
  await deleteApp(app);
}
