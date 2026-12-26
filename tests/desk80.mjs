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
  batch.set(db.doc('stays/asset80'), {
    title: 'Вилла у моря',
    id: 'asset80',
    destinationId,
    area: 'Bangtao',
    ownerId: uid,
    approvalStatus: 'approved',
  });
  await batch.commit();
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(18000);
    p.on('pageerror', (e) => {
      process.exitCode = 1;
      console.log('pageerror', e.name, e.message, e.stack?.slice(0, 400));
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
    p.on('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    await open('consoles&role=admin');
    const nav = consoleMenu(p);
    await nav
      .option('developers')
      .waitFor({ state: 'attached' });
    await p.locator('[data-desk]').waitFor();
    await p.locator('[data-desk]').getByText('Требуют внимания').waitFor();
    // Nothing is paid here, so the overview shows no money block. The register is in finance.
    await p.locator('[data-desk]').getByText('Проверять сейчас нечего.').waitFor();
    assert.equal(await p.locator('[data-desk]').getByText(/Счета в расчёте/).count(), 0);
    assert.equal(await nav.inputValue(), 'overview');
    await p.screenshot({ path: '/tmp/after80.png' });
    await nav.selectOption('listings');
    await p.locator('[data-record="asset80"] button').click();
    await p.getByLabel('Тип работы · Вилла у моря').selectOption('managed');
    await p.getByText('Изменения сохранены.').waitFor();
    assert.equal(
      (await db.doc('portfolioAssignments/stays_asset80').get()).data().mode,
      'managed',
    );
    await p.keyboard.press('Escape');
    await nav.selectOption('access');
    await p.getByText('Сотрудники и доступ', { exact: true }).last().waitFor();
    await nav.selectOption('overview');
    await p.setViewportSize({ width: 1440, height: 960 });
    await p.locator('[data-desk]').waitFor();
    await p.screenshot({ path: '/tmp/wide80.png' });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log('PASS desk');
  });
} finally {
  await deleteApp(app);
}
