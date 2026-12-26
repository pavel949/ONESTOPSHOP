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
    await db.doc('admins/' + uid).set({ active: true });
    for (const [i, status] of [
      'new',
      'new',
      'replied',
      'scheduled',
      'closed',
    ].entries()) {
      await db.doc('enquiries/OSS-C-104' + i).set({
        destinationId,
        userId: i === 4 ? uid : 'guest' + i,
        clientName: ['Анна', 'Виктор', 'Елена', 'Мария', 'Иван'][i],
        clientEmail: 'demo@example.test',
        clientPhone: '',
        subjectTitle: [
          'Вилла и трансфер',
          'Доставка букета',
          'Яхта на 10 гостей',
          'Просмотр квартиры',
          'Аренда автомобиля',
        ][i],
        enquiryType: 'service_enquiry',
        message: 'Тестовая заявка ' + i,
        status,
        urgency: i === 0 ? 'urgent' : 'normal',
        createdAtText: '2026-12-13',
      });
    }
    await open('consoles&role=admin');
    const menu = consoleMenu(p);
    await menu.selectOption('crm');
    await p.getByText('Найдено · 5', { exact: true }).waitFor();
    for (const width of [360, 1440]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(600);
      await p.screenshot({ path: '/tmp/crm105-' + width + '.png' });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await p.getByRole('button', { name: 'Список', exact: true }).click();
    const field = p.getByLabel('Поиск обращений');
    await field.fill('xx-none-105');
    await p.getByText('Сбросить фильтры', { exact: true }).click();
    await p.getByRole('button', { name: 'Срочные', exact: true }).click();
    await p.getByText('Найдено · 1', { exact: true }).waitFor();
    const click = async (name) =>
      p.getByRole('button', { name, exact: true }).click();
    await click('Создать сделку');
    await p.getByLabel('Сумма предложения').fill('15000,25');
    await p.getByLabel('Следующий шаг').fill('Уточнить даты поездки');
    await p.getByLabel('Этап сделки').selectOption('b');
    await click('Сохранить');
    await p.getByText('Сделки · 1', { exact: true }).waitFor();
    await click('Настроить воронку');
    await click('Добавить этап');
    await p.getByLabel('Поле 1').fill('Рейс');
    await p.getByLabel('Этап 2').fill('Подбор виллы');
    await click('Сохранить');
    await p.getByText('Подбор виллы · 1', { exact: true }).waitFor();
    await click('Контакты');
    await click('Добавить контакт');
    await p.getByLabel('Имя или название').fill('Тестовое агентство');
    await p
      .getByLabel('Электронная почта', { exact: true })
      .fill('hello@example.test');
    await click('Агент');
    await click('Сохранить');
    await p.getByRole('button', { name: /Тестовое агентство/ }).waitFor();
    await p.getByRole('button', { name: /Тестовое агентство/ }).click();
    await click('Новая сделка с контактом');
    await p.getByLabel('Название сделки').fill('Группа на 10 человек');
    await p.getByLabel('Рейс', { exact: true }).fill('F1');
    await p.getByLabel('Этап сделки').selectOption('e');
    await click('Сохранить');
    await p.getByText('Сделки · 2', { exact: true }).waitFor();
    await p.screenshot({ path: '/tmp/deals108.png' });
    await consoleMenu(p).selectOption('overview');
    const summary = p.getByRole('region', { name: 'Сводка CRM' });
    await summary.getByRole('button', { name: /Без следующего шага.*1/ }).waitFor();
    // The overview lists work to do: no total and no empty filters. The total is checked in the section above.
    assert.equal(await summary.getByRole('button', { name: /Все сделки/ }).count(), 0);
    assert.ok((await summary.getByRole('button').locator('strong').allInnerTexts()).every((n) => Number(n) > 0));
    // New enquiries are listed once, in the reply queue, and follow the server.
    const queue = p.getByRole('region', { name: 'Очередь ответов' });
    await queue.getByRole('heading', { name: 'Вопросы клиентов · 2' }).waitFor();
    await db.doc('enquiries/OSS-C-1041').update({ status: 'closed' });
    await queue.getByRole('heading', { name: 'Вопросы клиентов · 1' }).waitFor();
    await summary
      .getByRole('button', { name: /Без следующего шага.*1/ })
      .click();
    await p.getByText('Сделки · 1', { exact: true }).waitFor();
    await p.getByText('Группа на 10 человек', { exact: true }).waitFor();
    console.log('PASS dashboard, server update and filtered CRM');
    await click('Уведомления');
    const opt = p.getByLabel('Получать рекламные предложения здесь');
    await opt.click();
    await p.waitForFunction(
      () => document.querySelector('li input[type=checkbox]:checked') !== null,
    );
    await click('Уведомления');
    await click('Кампании');
    await click('Создать кампанию');
    await p.getByLabel('Название кампании').fill('Лето');
    await p.getByLabel('Текст предложения').fill('Тест');
    await click('Сохранить черновик');
    await p.getByRole('button', { name: /Лето/ }).click();
    await click('Утвердить без отправки');
    await p.getByRole('button', { name: /Лето.*Активна/ }).click();
    await p.getByLabel('Ссылка для соцсетей').waitFor();
    p.once('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    await click('Разместить у подписчиков');
    await p.getByText(/Размещено 1/).waitFor();
    await click('Уведомления');
    const offer = p.getByRole('link', { name: /Лето/ });
    await offer.waitFor();
    assert.match(
      await offer.getAttribute('href'),
      /utm_source=inbox&utm_campaign=/,
    );
    await opt.click();
    await offer.waitFor({ state: 'hidden' });
    await click('Уведомления');
    await click('Завершить кампанию');
    await p.getByRole('button', { name: /Лето.*Завершена/ }).waitFor();
    console.log('PASS campaigns');
    await click('Обращения');
    await click('Срочные');
    await p.getByText('Открыть сделку', { exact: true }).waitFor();
    console.log('PASS deal, pipeline, contact');
    await p
      .getByRole('button', { name: 'Открыть и ответить', exact: true })
      .click();
    await p.waitForFunction(
      () =>
        document.activeElement?.textContent?.includes('Тестовая заявка 0') &&
        document.activeElement.tagName !== 'BODY',
    );
    console.log(
      'PASS browser CRM board, list, empty, reset, urgent and correct thread',
    );
  });
} finally {
  await deleteApp(app);
}
