// Dedicated demo project. This test substitutes a synthetic bootstrap owner only inside the test build.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { createRequire } from 'node:module';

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
const projectId = 'demo-accept84';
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

const customerEmail = crypto.randomUUID() + '@example.test';
const customer = await getAuth(app).createUser({
  email: customerEmail,
  password,
  emailVerified: true,
});
const provider = {
  id: 'clean_' + crypto.randomUUID(),
  ownerId: worker.uid,
  title: 'Cleaning',
  name: 'Cleaning',
  destinationId: 'phuket',
  approvalStatus: 'approved',
  category: 'cleaning',
  priceAmount: 100,
};
await db.doc('serviceProviders/' + provider.id).create(provider);
Object.assign(process.env, {
  PAYMENT_SIGNING_SECRET: crypto.randomUUID(),
  ALLOW_SIMULATED_PAYMENTS: 'false',
  STRIPE_SECRET_KEY: '',
  STRIPE_WEBHOOK_SECRET: '',
  GEMINI_API_KEY: '',
  GOOGLE_MAPS_API_KEY: '',
  BANK_WIRE_BANK_NAME: '',
  BANK_WIRE_ACCOUNT_NUMBER: '',
  BANK_WIRE_ACCOUNT_NAME: '',
  BANK_WIRE_SWIFT: '',
});
const synthetic = (code) =>
  code.replace(
    /const BOOTSTRAPPED_ADMIN_EMAIL = '[^']+';/,
    "const BOOTSTRAPPED_ADMIN_EMAIL = '" + email + "';",
  );
const bundle = await build({
  stdin: {
    contents: readFileSync('server.ts', 'utf8')
      .replace('dotenv.config();', '')
      .replace(
        'startServer();',
        'module.exports = async()=>{await startLedger();return app};',
      ),
    loader: 'ts',
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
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
          contents: synthetic(readFileSync(r.path, 'utf8')).replace(
            '  startNotifier();',
            '  return;',
          ),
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
const api = await routes.exports();
const vite = await createServer({
  configFile: false,
  optimizeDeps: {
    include: [
      'react',
      'react-dom/client',
      'react/jsx-dev-runtime',
      'firebase/app',
      'firebase/auth',
      'firebase/firestore',
      '@firebase/util',
      'lucide-react',
      'firebase/storage',
    ],
    noDiscovery: true,
  },
  cacheDir: '/tmp/oss-accept84-vite-' + process.pid,
  server: {
    host: '127.0.0.1',
    port: 0,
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
          if (req.url.split('?')[0] === '/') {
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
        if (id.endsWith('/src/components/CheckoutSettlementPanel.tsx'))
          return (
            code +
            `
            import {createRoot} from 'react-dom/client';
            import {LanguageProvider} from '../i18n';
            import {CurrencyProvider} from '../currency';
            export function mountQuote(price) {
              const root = document.getElementById('crm');
              function Panel() {
                const [method,setMethod] = React.useState('card');
                return <CheckoutSettlementPanel grossAmountUsd={price}
                  paymentMethod={method} onChangePaymentMethod={setMethod}
                  onReadyChange={ready => root.dataset.ready = String(ready)}
                />;
              }
              createRoot(root).render(<LanguageProvider><CurrencyProvider>
                <Panel/>
              </CurrencyProvider></LanguageProvider>);
            }
          `
          );
        if (id.endsWith('/src/components/BusinessResults.tsx'))
          return (
            code +
            "\nimport {createRoot} from 'react-dom/client';export function mount(){createRoot(document.getElementById('crm')).render(React.createElement(BusinessResults,{destination:'phuket',go:()=>{}}))}"
          );
        if (!id.endsWith('/src/firebase.ts')) return;
        return (
          synthetic(code)
            .replace(
              'initializeApp(firebaseConfig)',
              "initializeApp({projectId:'demo-accept84',apiKey:'demo',authDomain:'demo-accept84.firebaseapp.com',appId:'demo'})",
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
          "\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {doc,getDocFromServer,signInWithEmailAndPassword};"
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
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(45000);
    const origin = 'http://127.0.0.1:' + vite.httpServer.address().port;
    await p.route('**/*', (r) =>
      [origin, 'http://' + fs, 'http://' + au].includes(
        new URL(r.request().url()).origin,
      )
        ? r.continue()
        : r.abort(),
    );
    await p.goto(origin + '/?utm_source=partner&utm_campaign=qa84&ref=agency7');
    await p.evaluate(
      async ({ email, password, admin }) => {
        const sdk = await import('/src/firebase.ts');
        await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
        if (admin)
          (await import('/src/components/BusinessResults.tsx')).mount();
      },
      { email, password, admin },
    );
    p.on('dialog', (d) => d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    return p;
  }

  const buyer = await page(customerEmail, false);
  const seller = await page(employeeEmail, false);
  const owner = await page(email, true);
  async function call(p, endpoint, body, status = 200) {
    const result = await p.evaluate(
      async ({ endpoint, body }) => {
        const { auth } = await import('/src/firebase.ts');
        const response = await fetch('/api/' + endpoint, {
          method: body ? 'POST' : 'GET',
          headers: {
            Authorization: 'Bearer ' + (await auth.currentUser.getIdToken()),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        });
        return {
          status: response.status,
          value: await response.json().catch(() => null),
        };
      },
      { endpoint, body },
    );
    assert.equal(result.status, status, endpoint + ' status ' + result.status);
    return result.value;
  }
  const report = 'owner/results?destination=phuket';
  await call(buyer, report, undefined, 403);
  await call(seller, report, undefined, 403);
  const lead = await buyer.evaluate(async (provider) => {
    const { auth } = await import('/src/firebase.ts');
    const { track } = await import('/src/utils/analytics.ts');
    track('tab_view', { tab: 'services', destination: 'phuket' });
    const api = await import('/src/services/firestoreService.ts');
    const { profile } = await api.ensureUserAccount(
      auth.currentUser,
      'phuket',
      'Phuket',
    );
    window.profile84 = profile;
    const input = {
      userId: auth.currentUser.uid,
      clientName: 'QA',
      clientEmail: auth.currentUser.email,
      clientPhone: '000',
      destinationId: 'phuket',
      enquiryType: 'service_enquiry',
      subjectTitle: 'Cleaning',
      serviceId: provider.id,
      targetOwnerId: provider.ownerId,
      message: 'Request service',
      intentId: crypto.randomUUID(),
    };
    const id = await api.createCustomerEnquiry(input);
    if (id !== (await api.createCustomerEnquiry(input)))
      throw Error('duplicate lead');
    return id;
  }, provider);
  await buyer.evaluate(async (price) => {
    const checkout =
      await import('/src/components/CheckoutSettlementPanel.tsx');
    checkout.mountQuote(price);
  }, provider.priceAmount);
  const cashier = buyer.getByRole('button', {
    name: /Через менеджера|Via manager/,
  });
  await buyer.locator('#crm[data-ready="true"]').waitFor();
  await cashier.tap();
  assert.equal(await cashier.getAttribute('aria-pressed'), 'true');
  assert.equal(await buyer.locator('button[aria-pressed]').count(), 1);
  assert.ok(
    await buyer.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    'PASS mobile checkout offered manager invoice only, touch selection enabled',
  );
  // Run the same quote and confirmation client used by ServicesMarketplace.
  const quote = await buyer.evaluate(async (provider) => {
    const { auth } = await import('/src/firebase.ts');
    const { verifyAndConfirmPayment } =
      await import('/src/components/CheckoutSettlementPanel.tsx');
    const api = await import('/src/services/firestoreService.ts');
    const payment = await verifyAndConfirmPayment({
      grossAmountUsd: provider.priceAmount,
      paymentMethod: 'manager_invoice',
      itemTitle: provider.name,
      customerEmail: window.profile84.email,
      referenceType: 'service_order',
    });
    await api.createServiceOrder({
      provider,
      profile: window.profile84,
      userId: auth.currentUser.uid,
      dateScheduled: '2032-02-01',
      paymentReference: payment.paymentReference,
      paymentMethod: payment.paymentMethod,
      receiptNumber: payment.receiptNumber,
    });
    return payment;
  }, provider);
  assert.equal(quote.invoiceStatus, 'unpaid');
  assert.equal(quote.netAmountUsd, 100);
  assert.ok(quote.receiptNumber);
  const sessionId = quote.paymentReference;
  const invoices = await db
    .collection('invoices')
    .where('paymentReference', '==', sessionId)
    .get();
  assert.equal(invoices.size, 1);
  const invoiceId = invoices.docs[0].id,
    order = invoices.docs[0].get('referenceId');
  const load = async (path) => (await db.doc(path).get()).data();
  const enquiry = await load('enquiries/' + lead),
    ticket = await load('serviceTickets/' + order);
  assert.equal(enquiry.userId, customer.uid);
  assert.equal(ticket.userId, customer.uid);
  assert.equal(ticket.receiptNumber, quote.receiptNumber);
  assert.equal(invoices.docs[0].get('receiptNumber'), quote.receiptNumber);
  assert.equal(ticket.providerOwnerId, worker.uid);
  assert.match(ticket.touch, /^partner:qa84:agency7:[a-f0-9]{32}$/);
  assert.equal(ticket.touch, enquiry.touch);
  const traffic = await db
    .collection('analyticsEvents')
    .where('props.click', '==', ticket.touch.split(':')[3])
    .get();
  assert.ok(traffic.docs.some((d) => d.get('name') === 'tab_view'));
  assert.equal(invoices.docs[0].get('status'), 'unpaid');
  console.log(
    'PASS campaign click, CRM lead replay, customer, provider and unpaid order',
  );
  const receipt = {
    sessionId,
    amountUsd: 100,
    currency: 'USD',
    cashReceipt: 'TEST84-' + sessionId,
  };
  await call(buyer, 'ledger/confirm-transfer', receipt, 403);
  await call(
    owner,
    'ledger/confirm-transfer',
    { ...receipt, amountUsd: 99 },
    409,
  );
  await call(owner, 'ledger/confirm-transfer', receipt);
  await call(owner, 'ledger/confirm-transfer', receipt);
  const findLine = async () =>
    (await call(owner, report)).report.rows.find((x) => x.id === invoiceId);
  const held = await findLine();
  assert.equal(held.heldUsd, 100);
  assert.equal(held.feeUsd, 0);
  for (const action of ['accept', 'complete'])
    await call(seller, 'ledger/fulfill', {
      action,
      invoiceId,
      ticketId: order,
    });
  await buyer.evaluate(
    async ({ invoiceId, order }) => {
      const { auth, db } = await import('/src/firebase.ts');
      const { doc, getDocFromServer } = await import('/src/firebase.ts');
      const api = await import('/src/services/firestoreService.ts');
      const load = async (name, id) =>
        (await getDocFromServer(doc(db, name, id))).data();
      await api.completeServiceOrderAndReleaseEscrow({
        invoice: await load('invoices', invoiceId),
        ticket: await load('serviceTickets', order),
        actingUid: auth.currentUser.uid,
      });
    },
    { invoiceId, order },
  );
  const line = await findLine();
  assert.equal(line.payableUsd, 88);
  assert.equal(line.feeUsd, 12);
  const pay = {
    invoiceId,
    payeeId: worker.uid,
    amountUsd: 88,
    currency: 'USD',
    reference: 'PAY84' + crypto.randomUUID(),
  };
  await call(owner, 'ledger/record-payout', { ...pay, amountUsd: 87 }, 409);
  await call(owner, 'ledger/record-payout', pay);
  assert.ok((await call(owner, 'ledger/record-payout', pay)).duplicate);
  const paid = await findLine();
  assert.equal(paid.paidOutUsd, 88);
  assert.equal(paid.payableUsd, 0);
  assert.equal(paid.receivedUsd - paid.paidOutUsd, paid.feeUsd);
  assert.equal(paid.review, false);
  console.log(
    'PASS customer cannot collect, wrong amounts refused, receipt and payout retries, supplier fulfilment, guest release, USD 100 - 88 = 12',
  );
  const retryReport = owner.getByRole('button', { name: 'Обновить отчёт' });
  for(const status of [403,503]){
    await owner.route('**/api/owner/results?*', route=>route.fulfill({status,body:'{}'}),{times:1});
    await retryReport.click();
    await owner.getByText(/Не удалось подтвердить данные всех реестров/).waitFor();
    assert.equal(await owner.getByText('Начисления и расходы').count(),0);
  }
  await owner.getByRole('button', { name: 'Обновить отчёт' }).click();
  await owner.getByText('Начисления и расходы').waitFor();
  const record = owner.getByLabel('Выберите запись');
  await record.selectOption('serviceTickets_' + order);
  await owner
    .getByLabel('Заявка этого клиента')
    .selectOption('enquiries_' + lead);
  await owner.getByLabel('Кто привёл клиента').selectOption('agent');
  await owner.getByLabel('Код партнёра по договору').fill('agency7');
  await owner.getByLabel('Вознаграждение', { exact: true }).selectOption('fee');
  await owner.getByLabel('Ставка, %').fill('12.50');
  await owner.getByRole('button', { name: 'Сохранить условия' }).click();
  await owner.getByText('Сохранена версия 1').waitFor();
  assert.equal(
    (
      await db
        .doc('businessOperations/phuket/channels/serviceTickets_' + order)
        .get()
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

  await owner.getByText(/Остаток комиссии после расходов.*10,50/).waitFor();
  assert.equal(
    (
      await db
        .doc('businessOperations/phuket/channels/serviceTickets_' + order)
        .get()
    ).get('lead'),
    'enquiries_' + lead,
  );
  console.log(
    'PASS owner UI links lead and order, 12.5% agent share, USD 10.50 remaining, 360/1440 px',
  );
  const day = new Date().toISOString().slice(0, 10),
    month = day.slice(0, 7);
  const statement = await owner.evaluate(
    async ({ receipt, pay, day, month }) =>
      (await import('/src/domain/statement.ts')).parseStatement(
        'reference,date,amount,currency\n' +
          receipt.cashReceipt +
          ',' +
          day +
          ',100,USD\n' +
          pay.reference +
          ',' +
          day +
          ',-88,USD',
        month,
      ),
    { receipt, pay, day, month },
  );
  const request = { destination: 'phuket', month, statement };
  const endpoint = 'owner/cash-check';
  await call(seller, endpoint, request, 403);
  const reconciled = await call(owner, endpoint, request);
  assert.deepEqual(reconciled.differences, []);
  assert.deepEqual(
    [
      reconciled.matched,
      reconciled.credits,
      reconciled.debits,
      reconciled.net,
      reconciled.statementNet,
    ],
    [2, 10000, 8800, 1200, 1200],
  );
  assert.equal(reconciled.ready, false);
  await call(owner, endpoint, { ...request, confirm: reconciled.digest }, 409);
  statement[0].amount -= 1;
  assert.equal(
    (await call(owner, endpoint, request)).differences[0].issue,
    'amount',
  );
  console.log(
    'PASS synthetic USD statement matched, one cent discrepancy detected, current period closure refused',
  );

  // Confirm a documented transfer, then reconcile the same deal after payment.
  statement[0].amount += 1;
  assert.equal(reconciled.period.summary.unpaid, 150);
  await owner.setViewportSize({ width: 360, height: 810 });
  const panel = owner
    .locator('details')
    .filter({
      has: owner.getByText('Выплаты агентам и туроператорам', { exact: true }),
    })
    .last();
  await owner.getByRole('button', { name: 'Обновить отчёт' }).click();
  await panel.locator('summary').click();
  await panel.locator('select').selectOption('agent/agency7');
  await panel.getByRole('checkbox').check();
  const bank = 'AGENT87' + crypto.randomUUID();
  await panel.getByLabel('Номер перевода из выписки').fill(bank);
  await panel.getByLabel('Дата списания по UTC').fill(day);
  await panel.getByLabel('Перечислено, USD').fill('1.50');
  await panel.getByRole('button', { name: 'Проверить начисления' }).click();
  await panel.getByLabel(/Проверил получателя/).check();
  assert.ok(
    await owner.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const registration = owner.waitForResponse((r) =>
    r.url().endsWith('/api/owner/agent-payment'),
  );
  await panel.getByRole('button', { name: 'Зарегистрировать выплату' }).click();
  assert.equal((await registration).status(), 200);
  const missing = await call(owner, endpoint, request);
  assert.equal(missing.differences[0].issue, 'missingStatement');
  const debit = await owner.evaluate(
    async ({ bank, day, month }) =>
      (await import('/src/domain/statement.ts')).parseStatement(
        'reference,date,amount,currency\n' + bank + ',' + day + ',-1.50,USD',
        month,
      ),
    { bank, day, month },
  );
  statement.push({ ...debit[0], line: 4 });
  const settled = await call(owner, endpoint, request);
  assert.deepEqual(settled.differences, []);
  assert.deepEqual(
    [
      settled.matched,
      settled.net,
      settled.period.summary.unpaid,
      settled.period.summary.margin,
    ],
    [3, 1050, 0, 1050],
  );
  console.log(
    'PASS mobile agent payment, missing withdrawal detected, three lines reconciled, USD 10.50 net',
  );
} finally {
  await browser.close();
  await vite.close();
  await deleteApp(app);
}
