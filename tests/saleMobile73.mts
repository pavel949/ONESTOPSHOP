import { mobileRun } from './mobileHarness.mjs';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import assert from 'node:assert/strict';
import { initLedger, ledgerDb } from '../server/ledger';
import { registerSaleFinance } from '../server/saleFinance';
import express from 'express';
import { once } from 'node:events';
import type { Page } from 'playwright';
import { consoleMenu } from './consoleMenu.mjs';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595');
process.env.LEDGER_PROJECT_ID = 'demo-onestop';
assert.ok(initLedger());
const app = getApp('ledger');
const api = express();
api.use(express.json());
registerSaleFinance(api);
const http = api.listen(0, '127.0.0.1');
await once(http, 'listening');
const addr = http.address();
assert.ok(addr && typeof addr !== 'string');
try {
  const db = ledgerDb()!;
  const email = 'sale' + Date.now() + '@example.test',
    password = crypto.randomUUID();
  const { uid } = await getAuth(app).createUser({
    email,
    password,
    emailVerified: true,
  });
  const batch = db.batch();
  batch.set(db.doc('admins/' + uid), { uid, active: true });
  batch.set(db.doc('appMeta/seedState'), { seeded: true });
  batch.set(db.doc('properties/house73'), {
    id:'house73',title:'QA Villa',area:'Kata',description:'Test',unitSummaries:[],image:'',propertyClass:'villa',rating:0,
    ownerId: 'partner',
    destinationId: 'phuket',
    approvalStatus: 'pending',
    dealModes: ['buy_resale'],
  });
  batch.set(db.doc('deals/contract73'), {
    id: 'contract73',
    dealMode: 'buy_resale',
    ownerId: 'partner',
    projectId: 'house73',
    projectTitle: 'QA Villa',
    userId: 'guest',
    clientName: 'Test',
    clientEmail: 'guest@example.test',
    budgetUsd: 100000,
    agreedPriceUsd: 100000,
    stage: 'closed',
    stageHistory: [],
    destinationId: 'phuket',
  });
  await batch.commit();
  await mobileRun(async (p: Page, base: string) => {
    p.setDefaultTimeout(18000);
    p.on('pageerror', (e) => {
      console.log(e.message.slice(0, 120));
      process.exitCode = 1;
    });
    p.on('dialog', (d) => void d.accept());
    p.addLocatorHandler(p.getByRole('alertdialog'), () => p.getByRole('alertdialog').getByRole('button', { name: /^(Подтвердить|Confirm)$/ }).click());
    const open = async (tab: string) => {
      await p.goto(base + '/?lang=ru&tab=' + tab, {
        waitUntil: 'domcontentloaded',
      });
      await p.locator('header button').first().waitFor({ timeout: 40000 });
    };
    await open('home');
    await p.evaluate(
      async ({ email, password }) => {
        const sdk = await import('/src/firebase.ts' as string);
        if (sdk.auth.emulatorConfig?.port !== 9595)
          throw Error('Emulator required');
        await sdk.signInWithEmailAndPassword(sdk.auth, email, password);
      },
      { email, password },
    );
    const btn = (name: string) => p.getByRole('button', { name, exact: true });
    await p.waitForTimeout(1500);
    await open('consoles&role=admin');
    const select = consoleMenu(p);
    await select.option('developers').waitFor({state:'attached',timeout:35000}).catch(async e=>{ console.log((await p.locator('body').innerText()).slice(0,330)); throw e; });
    await select.selectOption('developers');
    await btn('Сделки').tap();
    await btn('Закрытые и комиссии').tap();
    await btn('Комиссия и документы сделки').tap();
    await p.getByLabel('Комиссия по договору, %').fill('2,5');
    const amount = p.getByLabel('Фактически получено платформой, USD');
    const ref = p.getByLabel(/Номер операции по выписке/);
    await amount.fill('2499');
    await ref.fill('SALE-73');
    assert.ok(await btn('Подтвердить получение комиссии').isDisabled());
    await amount.fill('2500');
    await btn('Подтвердить получение комиссии').tap();
    await p.getByLabel(/Причина сторно/).fill('Synthetic correction');
    const entry = db.doc('saleCommissions/contract73');
    assert.equal((await entry.get()).get('commissionUsd'), 2500);
    await ref.fill('REV-73');
    await btn('Сторнировать запись').tap();
    await p.getByText(/Сторно · REV-73/).waitFor();
    await select.selectOption('finance');
    await p.getByText(/Сторно · REV-73/).waitFor();
    assert.equal((await entry.get()).get('status'), 'reversed');
    console.log(
      'PASS phone sale commission, incorrect amount blocked, reversal and finance dashboard',
    );
  }, addr.port);
} finally {
  http.close();
  await deleteApp(app);
}
