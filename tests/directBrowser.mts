/** Fresh local demo-onestop Auth (9595) and Firestore (8585) only. Run via emulators:exec. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { chromium, type Page, type Browser } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';

const projectId = 'demo-onestop';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
const app = initializeApp({ projectId }, 'direct-ui');
const db = getFirestore(app);
const api = 'http://127.0.0.1:3179';
const base = 'http://127.0.0.1:5379/?lang=ru&tab=';
const server = spawn('node', ['--import', 'tsx', 'server.ts'], {
  env: {
    ...process.env,
    PORT: '3179',
    NODE_ENV: 'production',
    LEDGER_PROJECT_ID: projectId,
    DIRECT_COMMISSION_DAYS: '7',
    STRIPE_SECRET_KEY: '',
    ALLOW_SIMULATED_PAYMENTS: 'false',
    PAYMENT_SIGNING_SECRET: crypto.randomUUID(),
    BANK_WIRE_BANK_NAME: 'Test Bank',
    BANK_WIRE_SWIFT: 'TESTDEMO',
    BANK_WIRE_ACCOUNT_NAME: 'Synthetic Test',
    BANK_WIRE_ACCOUNT_NUMBER: 'TEST-ONLY',
  },
  stdio: 'inherit',
});
let vite: ViteDevServer | undefined;
let browser: Browser | undefined;
const stamp = Date.now();
const users = { buyer: 'buyer' + stamp, supplier: 'supplier' + stamp, admin: 'admin' + stamp };
type Actor = keyof typeof users;
const phone = process.env.MOBILE_ACCEPTANCE === "1";
const pages = new Map<Actor, Page>();
const requestTitle = 'Direct Test ' + stamp;

async function login(actor: Actor) {
  const uid = users[actor],
    email = uid + '@example.test',
    password = crypto.randomUUID();
  await getAuth(app).createUser({ uid, email, password, emailVerified: true });
  if (actor === 'admin') await db.doc('admins/' + uid).set({ uid });
  const page = await browser!.newPage({
    serviceWorkers: 'block',
    ...(phone ? {hasTouch:true, isMobile:true} : {}),
    viewport: { width: phone ? 390 : actor === 'buyer' ? 390 : actor === 'supplier' ? 768 : 1280, height: 920 },
  });
  pages.set(actor, page);
  page.setDefaultTimeout(18000);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' && ['5379', '8585', '9595'].includes(url.port)
      ? route.continue()
      : route.abort();
  });
  page.on('pageerror', (e) => console.error(actor, e.name, e.message.slice(0, 80)));
  page.on('response', (r) => {
    if (r.url().includes('/api/ledger/direct') && !r.ok()) console.error(actor, 'direct API', r.status());
  });
  await page.goto(base + 'home');
  await page.locator('header button').first().waitFor();
  await page.evaluate(
    async (credentials) => {
      const sdk = await import('/src/firebase.ts' as string);
      await sdk.signInWithEmailAndPassword(sdk.auth, credentials.email, credentials.password);
    },
    { email, password },
  );
  await page.waitForTimeout(1500);
  return page;
}

async function show(actor: Actor) {
  const p = pages.get(actor)!;
  await p.goto(
    base + (actor === 'buyer' ? 'crm-profile' : 'consoles&role=' + (actor === 'admin' ? 'admin' : 'provider')),
  );
  if (actor === 'supplier') await p.locator('select[aria-label*="консоли"]').selectOption('provider');
  if (actor === 'admin' && phone) await p.locator('select[aria-label*="консоли"]').selectOption('finance');
  if (actor === 'admin' && !phone) await p.locator('aside').getByRole('button', { name: 'Финансы и выплаты' }).click();
  const card = p
    .getByTestId('direct-' + actor)
    .locator('article')
    .filter({ hasText: requestTitle });
  await card.waitFor();
  if (phone) {
    await card.scrollIntoViewIfNeeded();
    const bounds=await card.boundingBox();
    assert.ok(bounds && bounds.x>=0 && bounds.x+bounds.width<=390, actor+' order overflows');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=390),actor+' page overflows');
  }
  return card;
}

try {
  for (let n = 0; n < 100; n++) {
    assert.equal(server.exitCode, null);
    if (
      await fetch(api + '/readyz')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await sleep(250);
  }
  assert.ok((await fetch(api + '/readyz')).ok);
  await db.doc('appMeta/seedState').set({ seeded: true });
  const listingId = 'direct' + stamp;
  await db.doc('serviceProviders/' + listingId).set({
    id: listingId,
    name: requestTitle,
    nameRu: requestTitle,
    destinationId: 'phuket',
    category: 'legal',
    rating: 4.9,
    priceRate: '$100 / Review',
    priceAmount: 100,
    commissionOverridePct: 10,
    verifiedBadge: true,
    description: 'Synthetic test',
    ownerId: users.supplier,
    approvalStatus: 'approved',
  });
  vite = await createServer({
    cacheDir: '/tmp/direct-browser-vite',
    server: {
      hmr: false,
      watch: null,
      port: 5379,
      host: '127.0.0.1',
      strictPort: true,
      proxy: { '/api': { target: api } },
    },
    plugins: [
      {
        name: 'local-sdk',
        enforce: 'pre',
        transform(code, id) {
          if (!id.endsWith('/src/firebase.ts')) return;
          const local = code
            .replace(
              'initializeApp(firebaseConfig)',
              "initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})",
            )
            .replace(
              'getFirestore(app, firebaseConfig.firestoreDatabaseId)',
              "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8585)",
            )
            .replace(
              'getAuth(app);',
              "getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9595',{disableWarnings:true});",
            );
          assert.ok(local.includes('8585') && local.includes('9595') && local.includes('demo-onestop'));
          return (
            local +
            "\nimport {connectFirestoreEmulator} from 'firebase/firestore'; import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth'; export {signInWithEmailAndPassword};"
          );
        },
      },
    ],
  });
  await vite.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
  const buyer = await login('buyer');
  await buyer.goto(base + 'services');
  await buyer.getByRole('button', { name: 'Оплата поставщику', exact: true }).first().click();
  const dialog = buyer.locator('dialog[open]');
  await dialog.locator('input[type=date]').fill(new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10));
  await dialog.locator('input[type=number]').fill('2');
  await dialog.locator('textarea').fill('Synthetic test');
  await dialog.locator('button[type=submit]').click();
  await dialog.getByRole('button', { name: 'Мои заказы в профиле' }).click();
  await buyer.locator('article').filter({ hasText: requestTitle }).waitFor();
  const created = await db.collection('directOrders').where('buyerId', '==', users.buyer).get();
  assert.equal(created.size, 1);
  const doc = created.docs[0];
  assert.deepEqual(
    ['status', 'supplierId', 'amountUsd', 'commissionUsd'].map((f) => doc.get(f)),
    ['requested', users.supplier, 200, 20],
  );
  console.log('PASS buyer creation');
  await Promise.all([login('supplier'), login('admin')]);
  if (phone) {
    for (const actor of ['supplier','admin'] as const) {
      const page = pages.get(actor)!;
      await show(actor);
      const picker = page.locator('select[aria-label*="консоли"]');
      const sections = await picker.locator('option').evaluateAll(nodes => nodes.map(n => (n as HTMLOptionElement).value));
      assert.ok(sections.includes(actor === 'supplier' ? 'provider' : 'crm'));
      for (const width of [360,390,430]) {
        await page.setViewportSize({width,height:844});
        for (const section of sections) {
          await picker.selectOption(section);
          await page.waitForTimeout(250);
          assert.equal(await picker.inputValue(),section);
          const rect = await picker.boundingBox();
          assert.ok(rect && rect.height>=44 && rect.x>=0 && rect.x+rect.width<=width);
          const issues = await page.evaluate(()=>Array.from(document.querySelectorAll('button,input,select,textarea')).filter(el=>{
            const r=el.getBoundingClientRect();
            return r.width>0 && (r.right>innerWidth+1 || r.left< -1) && !el.closest('.overflow-x-auto');
          }).map(el=>el.outerHTML.slice(0,70)));
          console.log('layout',actor,width,section,JSON.stringify(issues.slice(0,3)));
          assert.deepEqual(issues,[],actor+' '+section+' '+width);
          if (actor==='supplier' && section==='provider') {
            for (const name of ['Добавить сервис / услугу','Добавить впечатление / тур']) {
              await page.getByRole('button',{name,exact:true}).tap();
              const modal=page.getByRole('dialog');
              await modal.waitFor();
              await page.waitForTimeout(300);
              assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().bottom<=innerHeight));
              if (name.includes('сервис')) {
                await modal.locator('#service-name').fill('Mobile example');
                await modal.locator('#service-price').fill('9');
                assert.equal(await modal.locator('#service-price').evaluate(el=>(el as HTMLInputElement).validity.rangeUnderflow),true);
              }
              await modal.locator('button').last().scrollIntoViewIfNeeded();
              await modal.getByRole('button',{name:'Закрыть форму'}).tap();
              await modal.waitFor({state:'hidden'});
            }
          }
        }
      }
      await page.setViewportSize({width:390,height:920});
    }
  }

  async function act(
    actor: Actor,
    name: string,
    expected: Record<string, unknown>,
    args: { amount?: string; reference?: string; reason?: string } = {},
  ) {
    console.log(actor, name);
    const p = pages.get(actor)!;
    const card = await show(actor);
    await card.getByRole('button', { name, exact: true }).click();
    const form = card.locator('form');
    for (const [key, value] of Object.entries(args)) await form.locator('[name=' + key + ']').fill(value);
    const submit = form.getByRole('button', { name: 'Подтвердить', exact: true });
    if (name === 'Подтвердить получение оплаты') {
      await form.locator('[name=amount]').fill('201');
      await submit.click();
      await form.getByRole('alert').waitFor();
      assert.equal((await doc.ref.get()).get('status'), 'accepted');
      await form.locator('[name=amount]').fill('200');
    }
    const answer = p.waitForResponse(
      (r) => r.url().endsWith('/api/ledger/direct/action') && r.request().method() === 'POST',
    );
    await submit.click();
    const response = await answer;
    assert.equal(response.status(), 200, name);
    const updated = await doc.ref.get();
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(updated.get(key), value, key);
    console.log('PASS', name);
  }
  const buyerCard=buyer.getByTestId('direct-buyer').locator('article').filter({hasText:requestTitle});
  await buyerCard.getByText(/Переписка по заказу/).click();
  await buyerCard.locator('textarea').fill('Meet at reception');
  await buyerCard.getByRole('button',{name:'Отправить сообщение'}).click();
  await buyerCard.getByText('Meet at reception',{exact:true}).waitFor();
  const inbox=await show('supplier');
  await inbox.getByText(/Переписка по заказу/).click();
  await inbox.getByText('Meet at reception',{exact:true}).waitFor();
  console.log('PASS order messages');
  await act('supplier', 'Принять заказ', { status: 'accepted' });
  await act(
    'supplier',
    'Подтвердить получение оплаты',
    { status: 'received' },
    { amount: '200', reference: 'DEMO-' + stamp },
  );
  await act('supplier', 'Отметить выполненным', { status: 'completed' });
  await act('buyer', 'Открыть спор', { dispute: 'Demo dispute' }, { reason: 'Demo dispute' });
  const frozen = await show('buyer');
  assert.equal(await frozen.getByRole('button', { name: 'Подтвердить получение услуги' }).count(), 0);
  await act('admin', 'Закрыть спор без возврата', { dispute: undefined }, { reason: 'Demo resolved' });
  await act('buyer', 'Подтвердить получение услуги', { status: 'approved', collectedUsd: 0 });
  const supplierCard = await show('supplier');
  await supplierCard.getByText('Банковские реквизиты для комиссии').click();
  await supplierCard.getByText(/TEST-ONLY/).waitFor();
  const ref = 'COM-' + stamp;
  await act(
    'supplier',
    'Сообщить об уплате комиссии',
    { 'claim.amountUsd': 5, collectedUsd: 0 },
    { amount: '5', reference: ref },
  );
  await act(
    'admin',
    'Подтвердить поступление комиссии',
    { claim: undefined, collectedUsd: 5 },
    { amount: '5', reference: ref },
  );
  await act(
    'admin',
    'Подтвердить поступление комиссии',
    { collectedUsd: 20 },
    { amount: '15', reference: ref + '-2' },
  );
  assert.equal((await doc.ref.get()).get('payments').length, 2);
  await show('admin');
  const totals=pages.get('admin')!.getByTestId('direct-admin').locator('dl');
  assert.deepEqual(await totals.first().locator('dd').allTextContents(),['200.00 USD','20.00 USD','20.00 USD','0.00 USD','0.00 USD','0.00 USD','0.00 USD']);
  assert.deepEqual(await totals.nth(1).locator('dd').allTextContents(),Array(3).fill('0.00 USD'));
  assert.equal(await totals.count(),2);
  const paid = await show('supplier');
  assert.equal(await paid.getByRole('button', { name: 'Сообщить об уплате комиссии' }).count(), 0);
  console.log('PASS full UI cycle, 3 roles, 2 commission receipts');
} catch (error) {
  for (const [actor, page] of pages) {
    console.log(
      actor,
      (
        await page
          .locator('body')
          .innerText({ timeout: 1500 })
          .catch(() => '')
      ).slice(0, 600),
    );
  }
  throw error;
} finally {
  await browser?.close();
  await vite?.close();
  server.kill();
  await deleteApp(app);
}
