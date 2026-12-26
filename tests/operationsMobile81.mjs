// Dedicated demo project. This test substitutes a synthetic bootstrap owner only inside the test build.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import express from 'express';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
const hosts = [
  process.env.FIRESTORE_EMULATOR_HOST,
  process.env.FIREBASE_AUTH_EMULATOR_HOST,
];
for (const h of hosts) assert.match(h || '', /^127\.0\.0\.1:\d+$/);
const [fs, au] = hosts;
const projectId = 'demo-onestop';
process.env.LEDGER_PROJECT_ID = projectId;
const app = initializeApp({ projectId }, 'owner-team-test');
const db = getFirestore(app);
const email = crypto.randomUUID() + '@example.test',
  password = crypto.randomUUID();
const { uid } = await getAuth(app).createUser({
  email,
  password,
  emailVerified: true,
});
const employeeEmail = crypto.randomUUID() + '@example.test';
const worker = await getAuth(app).createUser({
  email: employeeEmail,
  password,
  emailVerified: true,
});
await db.doc('admins/' + uid).set({ active: true });
const order = crypto.randomUUID();
await db.doc('bookings/' + order).set({
  status: 'active',
  userId: 'guest82',
  stayTitle: 'Дом у моря',
  destinationId: 'phuket',
  clientEmail: 'private@example.test',
});
await db.doc('enquiries/' + order).set({
  userId: 'guest82',
  destinationId: 'phuket',
  touch: 'partner:winter:agency7:' + 'a'.repeat(32),
});
const synthetic = (code) =>
  code.replace(
    /const BOOTSTRAPPED_ADMIN_EMAIL = '[^']+';/,
    "const BOOTSTRAPPED_ADMIN_EMAIL = '" + email + "';",
  );
const bundle = await build({
  stdin: {
    contents:
      "import {initLedger} from './server/ledger';import {registerBusinessTasks} from './server/businessTasks';import {registerBusinessStaff} from './server/businessStaff';import {registerBusinessOverview} from './server/businessOverview';import {registerMarketSignals} from './server/marketSignals';import {registerJourney} from './server/journey';import {registerBusinessCosts} from './server/businessCosts';initLedger();module.exports=(app)=>{registerBusinessCosts(app);registerJourney(app);registerBusinessOverview(app);registerMarketSignals(app);registerBusinessTasks(app);registerBusinessStaff(app)}",
    resolveDir: process.cwd(),
  },
  platform: 'node',
  bundle: true,
  packages: 'external',
  write: false,
  format: 'cjs',
  plugins: [
    {
      name: 'synthetic',
      setup(ctx) {
        ctx.onLoad({ filter: /server\/ledger.ts$/ }, (r) => ({
          loader: 'ts',
          contents: synthetic(readFileSync(r.path, 'utf8')),
        }));
      },
    },
  ],
});
const routes = { exports: {} };
new Function('module', 'require', bundle.outputFiles[0].text)(
  routes,
  createRequire(import.meta.url),
);
const api = express();
api.use(express.json());
routes.exports(api);
const vite = await createServer({
  configFile: false,
  cacheDir: '/tmp/oss-ops81-vite',
  server: {
    host: '127.0.0.1',
    port: 15381,
    strictPort: true,
    hmr: false,
    watch: null,
  },
  plugins: [
    {
      name: 'local-test',
      enforce: 'pre',
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.setHeader('Content-Type', 'text/html');
            return res.end(
              '<meta name="viewport" content="width=device-width"><div id="crm"></div>',
            );
          }
          if (req.url.startsWith('/api/')) return api(req, res);
          next();
        });
      },
      transform(code, id) {
        if (id.endsWith('/src/components/BusinessTasks.tsx'))
          return (
            code +
            "\nimport {createRoot} from 'react-dom/client';import BusinessResults from './BusinessResults'; import MarketSignals from './MarketSignals'; import OperatorAccess from './OperatorAccess';export function mount(admin){createRoot(document.getElementById('crm')).render(React.createElement('main',null,admin&&React.createElement(BusinessResults,{destination:'phuket',go:()=>{}}),admin&&React.createElement(MarketSignals,{destination:'phuket'}),admin&&React.createElement(OperatorAccess,{destination:'phuket'}), React.createElement(BusinessTasks,{uid:auth.currentUser.uid,admin,destination:'phuket'})))}"
          );
        if (!id.endsWith('/src/firebase.ts')) return;
        return (
          synthetic(code)
            .replace(
              'initializeApp(firebaseConfig)',
              "initializeApp({projectId:'demo-onestop',apiKey:'demo',authDomain:'demo-onestop.firebaseapp.com',appId:'demo'})",
            )
            .replace(
              'getFirestore(app, firebaseConfig.firestoreDatabaseId)',
              "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1'," +
                fs.split(':')[1] +
                ')',
            )
            .replace(
              'getAuth(app);',
              "getAuth(app);connectAuthEmulator(auth,'http://" +
                au +
                "',{disableWarnings:true});",
            ) +
          "\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {signInWithEmailAndPassword};"
        );
      },
    },
  ],
});
await vite.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
});
try {
  async function page(email, admin) {
    const p = await browser.newPage({
      viewport: { width: 360, height: 740 },
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(12000);
    const origin = 'http://127.0.0.1:15381';
    await p.route('**/*', (r) =>
      [origin, 'http://' + fs, 'http://' + au].includes(
        new URL(r.request().url()).origin,
      )
        ? r.continue()
        : r.abort(),
    );
    await p.goto(origin);
    await p.evaluate(
      async ({ email, password, admin }) => {
        const sdk = await import('/src/firebase.ts');
        await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
        const C = await import('/src/components/BusinessTasks.tsx');
        C.mount(admin);
      },
      { email, password, admin },
    );
    p.on('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    return p;
  }
  const owner = await page(email, true);
  await owner.getByText('Что делают посетители').waitFor();
  await owner.locator('[data-rent-to-buy]').getByText('Из них сначала было жильё').waitFor();
  await owner.getByText('Начисления и расходы').waitFor();
  const record = owner.getByLabel('Выберите запись');
  await record.selectOption('bookings_' + order);
  await owner
    .getByLabel('Заявка этого клиента')
    .selectOption('enquiries_' + order);
  await owner.getByLabel('Кто привёл клиента').selectOption('agent');
  await owner.getByLabel('Код партнёра по договору').fill('agency7');
  await owner.getByLabel('Вознаграждение', { exact: true }).selectOption('fee');
  await owner.getByLabel('Ставка, %').fill('12.50');
  await owner.getByRole('button', { name: 'Сохранить условия' }).click();
  await owner.getByText('Сохранена версия 1').waitFor();
  assert.equal(
    (
      await db.doc('businessOperations/phuket/channels/bookings_' + order).get()
    ).data().amount,
    1250,
  );
  for (const width of [360, 1440]) {
    await owner.setViewportSize({ width, height: 810 });
    assert.ok(
      await owner.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await owner.setViewportSize({ width: 360, height: 740 });
  const staff = await page(employeeEmail, false);
  const btn = (page, name) => page.getByRole('button', { name, exact: true });
  await owner.getByLabel('Почта сотрудника').fill(employeeEmail);
  await btn(owner, 'Назначить оператора').click();
  await owner
    .locator('div.border-t')
    .filter({ hasText: employeeEmail })
    .getByRole('button', { name: 'Отозвать доступ' })
    .waitFor();
  await staff.getByText('Мои задания', { exact: true }).waitFor();
  await btn(owner, 'Обновить задания').click();
  await owner.getByText('Новое задание', { exact: true }).click();
  await owner.getByLabel('ID заказа').fill(order);
  await owner.getByLabel('Что сделать').fill('Проверить квартиру');
  await owner.locator('select[name=assignedTo]').selectOption(worker.uid);
  await owner.getByLabel('Срок по времени Пхукета').fill('2040-04-20T08:00');
  await btn(owner, 'Назначить задание').click();
  await owner.getByText('Проверить квартиру · Назначено').waitFor();
  await btn(staff, 'Обновить задания').click();
  await btn(staff, 'Взять в работу').click();
  await staff.getByText('Проверить квартиру · В работе').waitFor();
  assert.ok(
    !(await staff.locator('body').innerText()).includes('private@example.test'),
  );
  await staff.getByLabel('Комментарий к заданию').fill('Всё в порядке');
  await btn(staff, 'Передать на проверку').click();
  await staff.getByText('Проверить квартиру · На проверке').waitFor();
  await btn(owner, 'Обновить задания').click();
  await btn(owner, 'Принять').click();
  await owner.getByLabel('Фильтр заданий').selectOption('done');
  await owner.getByText('Проверить квартиру · Принято').waitFor();
  await btn(owner, 'История задания').click();
  await owner.getByText('Последние 50 изменений').waitFor();
  await owner
    .locator('div.border-t')
    .filter({ hasText: employeeEmail })
    .getByRole('button', { name: 'Отозвать доступ' })
    .click();
  await staff
    .getByText('Мои задания', { exact: true })
    .waitFor({ state: 'hidden' });
  assert.equal(
    (await db.doc('businessStaff/' + worker.uid).get()).get('active'),
    false,
  );
  const denied = await staff.evaluate(async () => {
    const sdk = await import('/src/firebase.ts');
    return (
      await fetch('/api/business/tasks', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + (await sdk.auth.currentUser.getIdToken()),
        },
        body: JSON.stringify({ action: 'list', destination: 'phuket' }),
      })
    ).status;
  });
  assert.equal(denied, 403);
  await owner.getByLabel('Роль сотрудника').selectOption('accountant');
  await owner.getByLabel('Почта сотрудника').fill(employeeEmail);
  await btn(owner, 'Назначить бухгалтера').click();
  await staff.getByText('Расходы платформы', { exact: true }).waitFor();
  const cost = (p, body) =>
    p.evaluate(async (payload) => {
      const sdk = await import('/src/firebase.ts');
      const response = await fetch(
        '/api/admin/business-costs?destination=phuket',
        {
          method: 'POST',
          headers: {
            Authorization:
              'Bearer ' + (await sdk.auth.currentUser.getIdToken()),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ destinationId: 'phuket', ...payload }),
        },
      );
      return {
        status: response.status,
        id: (await response.json().catch(() => ({}))).id,
      };
    }, body);
  const draft = {
    action: 'submit',
    date: '2025-10-01',
    receipt: 'Test83' + order.slice(0, 8),
    category: 'marketing',
    amountUsd: '2.00',
    memo: 'Synthetic campaign',
    source: 'bookings',
    refId: order,
  };
  const bill = await cost(staff, draft);
  assert.equal(bill.status, 200);
  const approve = { action: 'approve', version: 1, id: bill.id };
  assert.equal((await cost(staff, approve)).status, 403);
  const close = {
    action: 'close',
    month: '2025-10',
    count: 1,
    amountCents: 200,
  };
  assert.equal((await cost(owner, close)).status, 409);
  assert.equal((await cost(owner, approve)).status, 200);
  const pay = {
    action: 'pay',
    version: 2,
    id: bill.id,
    paidDate: draft.date,
    amountUsd: '2.00',
    paymentRef: 'Pay83' + order.slice(0, 8),
  };
  assert.equal((await cost(owner, pay)).status, 403);
  assert.equal((await cost(staff, pay)).status, 200);
  assert.equal((await cost(staff, close)).status, 403);
  assert.equal((await cost(owner, close)).status, 200);
  assert.equal(
    (await cost(staff, { ...draft, receipt: draft.receipt + 'b' })).status,
    409,
  );
  await owner.getByText('Сверка с выпиской и кассой', { exact: true }).click();
  await owner.getByLabel('Месяц сверки').fill('2025-10');
  const upload = async (amount) =>
    owner.getByLabel('Выписка', { exact: true }).setInputFiles({
      name: 'bank.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'reference,date,amount,currency\n' +
          pay.paymentRef +
          ',2025-10-01,' +
          amount +
          ',USD',
      ),
    });
  await upload('-2.01');
  await owner.getByText(/Сумма или знак не совпадают/).waitFor();
  await upload('-2.00');
  await btn(owner, 'Зафиксировать сверку за 2025-10').click();
  await owner.getByText(/Сверка сохранена · версия 1/).waitFor();
  assert.equal(
    (await db.doc('businessOperations/phuket/cashChecks/2025-10').get()).get(
      'debits',
    ),
    200,
  );
  await owner.getByLabel('На начало, USD').fill('5.00');
  await owner.getByLabel('На конец, USD').fill('4.00');
  await upload('-2.00');
  await owner.getByText(/Остатки не сходятся/).waitFor();
  await owner.getByLabel('На конец, USD').fill('3.00');
  await upload('-2.00');
  await owner.getByLabel('Причина корректировки').fill('Balance statement attached');
  await btn(owner,'Зафиксировать сверку за 2025-10').click();
  await owner.getByText(/Сверка сохранена · версия 2/).waitFor();
  const snapshot=await db.doc('businessOperations/phuket/cashChecks/2025-10/versions/2').get();
  assert.equal(snapshot.get('balance.closing'),300);
  assert.equal(snapshot.get('summary.margin'),-200);
  assert.equal(snapshot.get('priorDigest'),(await db.doc('businessOperations/phuket/cashChecks/2025-10/versions/1').get()).get('digest'));
  console.log('PASS expense statement discrepancy, balance controls, linked revision');

  await owner
    .locator('div.border-t')
    .filter({ hasText: employeeEmail })
    .getByRole('button', { name: 'Отозвать доступ' })
    .click();
  await staff
    .getByText('Расходы платформы', { exact: true })
    .waitFor({ state: 'hidden' });
  assert.equal((await cost(staff, draft)).status, 403);
  console.log(
    'PASS accountant scope, approval separation, month close, late write blocked, revocation',
  );

  console.log(
    'PASS owner, verified employee, assignment, worker submission, acceptance, history and access revocation (HTTP + Chromium 360px)',
  );

  await db
    .doc('businessStaff/secondOperator')
    .set({
      active: true,
      uid: 'secondOperator',
      role: 'operator',
      email: 'secondary@example.test',
      expiresAt: new Date(Date.now() + 3600000),
      destinationId: 'phuket',
    });
  await owner.getByLabel('Роль сотрудника').selectOption('dispatcher');
  await owner.getByLabel('Почта сотрудника').fill(employeeEmail);
  await btn(owner, 'Назначить диспетчера').click();
  await staff.getByText('Новое задание', { exact: true }).click();
  await btn(staff, 'Показать заказы региона').click();
  await staff.getByRole('button', { name: /Дом у моря/ }).click();
  assert.equal(await staff.getByLabel('ID заказа').inputValue(), order);
  await owner
    .locator('div.border-t')
    .filter({ hasText: employeeEmail })
    .getByRole('button', { name: 'Отозвать доступ' })
    .click();
  await staff
    .getByText('Новое задание', { exact: true })
    .waitFor({ state: 'hidden' });
  await db.doc('enquiries/' + order).update({
    enquiryType: 'service_enquiry',
    status: 'new',
    message: 'Текст клиента',
    subjectTitle: 'Уборка',
  });
  await owner.getByLabel('Роль сотрудника').selectOption('sales');
  await owner.getByLabel('Почта сотрудника').fill(employeeEmail);
  await btn(owner, 'Назначить менеджера').click();
  await staff.getByLabel('Следующий контакт').fill('2040-04-20T08:00');
  assert.ok(
    !(await staff.locator('body').innerText()).includes('Текст клиента'),
  );
  await btn(staff, 'Взять обращение').click();
  await staff.getByText('Клиент · Текст клиента').waitFor();
  await staff.getByLabel('Ответ клиенту').fill('Уточните удобное время');
  await btn(staff, 'Отправить ответ').click();
  await staff.getByText('Ответ отправлен в переписку.').waitFor();
  assert.equal(
    (await db.doc('enquiries/' + order).get()).get('status'),
    'replied',
  );
  await owner
    .locator('div.border-t')
    .filter({ hasText: employeeEmail })
    .getByRole('button', { name: 'Отозвать доступ' })
    .click();
  await staff.getByText('Обращения отдела продаж').waitFor({ state: 'hidden' });
  console.log(
    'PASS dispatcher order selection, sales claim, reply, both roles revoked (360px)',
  );
  await btn(owner, 'Проверить очереди').click();
  const expired = owner.getByRole('button', { name: /Обращение · Нет действующего доступа/ });
  await expired.waitFor();
  await owner.getByLabel('Роль сотрудника').selectOption('sales_dispatcher');
  await owner.getByLabel('Почта сотрудника').fill(employeeEmail);
  await btn(owner, 'Совместить продажи и диспетчеризацию').click();
  await staff.getByText('Новое задание', { exact: true }).waitFor();
  await staff.getByText('Обращения отдела продаж', { exact: true }).waitFor();
  await expired.click();
  await owner.getByLabel('Ответственный за обращение').selectOption(worker.uid);
  await owner.getByLabel('Срок следующего контакта').fill('2040-04-21T08:00');
  await owner.getByRole('button', { name: /^(Изменить назначение|Назначить ответственного)$/ }).click();
  await owner.getByText('Изменения сохранены.', { exact: true }).waitFor();
  assert.equal((await db.doc('businessOperations/phuket/sales/'+order).get()).get('due'),'2040-04-21T01:00:00.000Z');
  await btn(owner, 'К общей очереди').click();
  await btn(owner, 'Проверить очереди').click();
  await owner.getByText(/Требуют внимания · 0/).waitFor();
  await owner.locator('div.border-t').filter({ hasText: employeeEmail })
    .getByRole('button', {name:'Отозвать доступ'}).click();
  await staff.getByText('Обращения отдела продаж').waitFor({ state: 'hidden' });
  await staff.getByText('Новое задание', { exact: true }).waitFor({ state: 'hidden' });
  console.log('PASS whole-region attention queue, sales assignment and dual-role revocation at 360px');
} finally {
  await browser.close();
  await vite.close();
  await deleteApp(app);
}
