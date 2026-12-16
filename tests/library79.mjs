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
  batch.set(db.doc('admins/' + uid), { uid });
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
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
    await open('consoles&role=admin&desk=content');
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    const editor = p
      .locator('details')
      .filter({ hasText: 'Редакция гидов по Пхукету' })
      .last();
    await editor.locator('summary').first().click();
    await btn('Новый материал').click();
    await editor.getByLabel('Заголовок').fill('Проверка публикации');
    await editor.locator('textarea').fill('Синтетический текст');
    await editor.locator('input[type=date]').fill('2039-01-01');
    await btn('Сохранить черновик').click();
    await editor.getByText('Черновик сохранён').waitFor();
    const drafts = db.collection('guideBooks/phuket/drafts');
    const draft = (await drafts.get()).docs[0];
    const live = db.doc('guideBooks/phuket/published/' + draft.id);
    assert.equal((await live.get()).exists, false);
    await editor.getByText(/Черновик · Проверка публикации/).click();
    await btn('Опубликовать').click();
    await editor.getByText('Материал опубликован').waitFor();
    assert.equal(
      (await live.get()).data().content.title,
      'Проверка публикации',
    );
    assert.equal((await draft.ref.get()).exists, false);
    console.log('PASS draft and publish');
    await open('home');
    await p.getByRole('link', {name:'Все гиды',exact:true}).click();
    const dialog = p.locator('#lifestyle-library');
    await dialog.getByText('Проверка публикации').click();
    await btn('Подписаться · Переезд').click();
    await dialog
      .getByRole('status')
      .filter({ hasText: 'Новые материалы появятся' })
      .waitFor();
    assert.deepEqual(
      (
        await db.doc('guideReaders/' + uid + '/destinations/phuket').get()
      ).data().following,
      ['Переезд'],
    );
    await btn('← Все материалы').tap();
    await btn('Подписки · 1').click();
    await dialog.getByText('Проверка публикации').waitFor();
    await btn('Отписаться · Переезд').click();
    await dialog.getByText('Подписка отменена').waitFor();
    await btn('Сбросить').click();
    await dialog.locator('select').nth(2).selectOption('Район');
    assert.equal(await dialog.locator('img').count(), 19);
    assert.equal(await dialog.locator('strong').count(), 19);
    await dialog.locator('img').evaluateAll((imgs) =>
      Promise.all(
        imgs.map((i) => {
          i.loading = 'eager';
          return i.decode();
        }),
      ),
    );
    await dialog.screenshot({ path: (process.env.TMPDIR || '/tmp') + '/guides79.png' });
    await dialog.getByLabel('Поиск по гидам').fill('Лаян');
    await dialog
      .getByText('Бангтао / Лаян', { exact: true })
      .filter({ visible: true })
      .last()
      .click();
    await dialog.locator('[data-guide=homes]').waitFor();
    assert.equal(
      await dialog.locator('[data-guide=homes] > div > button').count(),
      7,
    );
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    console.log('PASS subscriptions, photos, search, residences');
    await open('consoles&role=admin&desk=content');
    await editor.locator('summary').first().click();
    await editor.getByRole('button', { name: /^(?!Черновик).* · Проверка публикации · / }).click();
    await live.update({ updated: new Date() });
    await btn('Снять с публикации').click();
    await editor.getByText(/Есть другая версия/).waitFor();
    assert.equal((await live.get()).data().hidden, false);
    console.log('PASS conflict');
    await editor.getByRole('button', { name: 'Закрыть', exact: true }).click();
    await editor.getByRole('button', { name: /^(?!Черновик).* · Проверка публикации · / }).click();
    await btn('Снять с публикации').click();
    await editor.getByText('Материал снят с публикации').waitFor();
    assert.equal((await live.get()).data().content, null);
    assert.equal(
      (await draft.ref.get()).data().content.title,
      'Проверка публикации',
    );
    console.log('PASS archive and draft recovery');
  });
} finally {
  await deleteApp(app);
}
