// An administrator edits a guide, a situation and a site text; the public pages show the result.
import { mobileRun } from './mobileHarness.mjs';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId: 'demo-onestop' });
try {
  const db = getFirestore(app), password = crypto.randomUUID();
  const admin = await getAuth(app).createUser({ email: crypto.randomUUID() + '@example.test', password, emailVerified: true });
  await db.doc('admins/' + admin.uid).set({ active: true });
  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => { console.log(e.message.slice(0, 250)); process.exitCode = 1; });
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: 'Подтвердить' }).click());
    await p.goto(base + '/tests/editor80.html', { waitUntil: 'domcontentloaded' });
    await p.evaluate(async ({ email, password }) => {
      const sdk = await import('/src/firebase.ts');
      if (sdk.auth.emulatorConfig?.port !== 9595) throw Error('Expected local emulator');
      await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
      (await import('/tests/contentMount.tsx')).mount();
    }, { email: admin.email, password });
    const button = (name) => p.getByRole('button', { name, exact: true });
    const fits = async (name) => {
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' fits the phone');
      if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/content-' + name + '.png' });
    };

    await p.getByLabel('Поиск по гидам').fill('TM30');
    await p.locator('[data-guide-row=tm30]').waitFor();
    await fits('guides');
    await p.locator('[data-guide-row=tm30]').click();
    const body = p.getByRole('textbox', { name: 'Текст', exact: true });
    assert.ok((await body.inputValue()).length > 200, 'the whole guide opens');
    const title = p.getByRole('textbox', { name: 'Заголовок', exact: true });
    await title.fill('Т'.repeat(95));
    await p.getByText('Не помещается. Сократите знаков на 15').waitFor();
    await fits('long-title');
    await button('Опубликовать').click();
    await p.getByRole('status').getByText(/Заголовок \(русский\) не помещается/).waitFor();
    assert.equal((await db.doc('guideBooks/phuket/published/tm30').get()).exists, false, 'an oversized title is not published');
    await title.fill('TM30 проверка');
    await fits('guide');
    await button('Опубликовать').click();
    await p.getByText('Материал опубликован').waitFor();
    assert.equal((await db.doc('guideBooks/phuket/published/tm30').get()).get('content.title'), 'TM30 проверка');

    await p.getByRole('tab', { name: 'Ситуации' }).click();
    const row = p.locator('[data-situation-row=tm30]');
    await row.getByRole('button', { expanded: false }).click();
    await row.getByLabel('Название', { exact: true }).fill('Т'.repeat(61));
    await row.getByText('Название: сократите знаков на 1.').waitFor();
    assert.ok(await row.getByRole('button', { name: 'Сохранить', exact: true }).isDisabled());
    await row.getByLabel('Название', { exact: true }).fill('TM30 за сутки');
    await fits('situation');
    await row.getByRole('button', { name: 'Сохранить', exact: true }).click();
    await p.getByText(/Сохранено/).waitFor();
    await p.getByRole('button', { name: 'Выше: TM30 за сутки' }).click();
    await p.getByText('Порядок сохранён.').waitFor();
    const list = (await db.doc('platformRegistries/situations_phuket').get()).get('payload.list');
    assert.equal(list.find((s) => s.id === 'tm30').ru, 'TM30 за сутки');
    assert.ok(list.findIndex((s) => s.id === 'tm30') < list.findIndex((s) => s.id === 'repair'));
    await button('Новая ситуация').click();
    await p.getByLabel('Название', { exact: true }).fill('Перевезти кошку');
    await p.getByLabel('Название на английском').fill('Bring a cat');
    await p.getByLabel('Добавить: Гиды').selectOption('tm30');
    await button('Сохранить').click();
    await p.locator('[data-situation-row=bring-a-cat]').waitFor();

    await p.getByRole('tab', { name: 'Тексты сайта' }).click();
    await p.getByLabel('Поиск по текстам сайта').fill('Нет Вашей ситуации?');
    const text = p.locator('section[aria-label="Тексты сайта"] li button').first();
    await text.click();
    await p.getByLabel('Русский').fill('Напишите нам, и мы всё уладим 24/7. '.repeat(4));
    await p.getByText(/текст не поместится на своём месте/).waitFor();
    await p.getByText(/Не обещайте нашу помощь круглосуточно/).waitFor();
    assert.ok(await button('Сохранить').first().isDisabled());
    if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/content-hints.png' });
    await p.getByLabel('Русский').fill('Не нашли своё?');
    await fits('texts');
    await button('Сохранить').first().click();
    await p.getByText(/Сохранено/).waitFor();
    assert.equal((await db.doc('platformRegistries/ui_ru').get()).get('payload.copy')['Нет Вашей ситуации?'], 'Не нашли своё?');

    await p.goto(base + '/phuket/life?lang=ru', { waitUntil: 'domcontentloaded' });
    await p.getByText('Не нашли своё?').waitFor({ timeout: 40000 });
    await p.locator('[data-situation=bring-a-cat]').waitFor();
    await p.getByText('TM30 за сутки').click();
    await p.getByRole('link', { name: 'TM30 проверка' }).waitFor();
    assert.match(p.url(), /\/phuket\/life\/tm30\?/);
    console.log('PASS guide, situation and text reach the site');
  });
} finally {
  await deleteApp(app);
}
