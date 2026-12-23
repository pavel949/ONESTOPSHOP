import { it, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { initializeApp as init, deleteApp as close } from 'firebase/app';
import { getAuth as clientAuth, connectAuthEmulator, signInWithEmailAndPassword } from 'firebase/auth';
import {
  getFirestore as clientDb,
  connectFirestoreEmulator,
  writeBatch,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { offlineSummary, offlineCsv } from '../src/domain/offlineReport';
import type { OfflineRow } from '../server/offline';
import { BOOTSTRAPPED_ADMIN_EMAIL } from '../src/firebaseErrors';
import { consoleMenu } from './consoleMenu.mjs';

const projectId = 'demo-onestop';
const host = process.env.FIRESTORE_EMULATOR_HOST!,
  authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST!;
for (const target of [host, authHost]) assert.match(target, /^(localhost|127\.0\.0\.1):\d+$/);
const app = initializeApp({ projectId }, 'offline-test'),
  db = getFirestore(app);
const clients = ['buyer', 'owner', 'admin'].map((name) => init({ projectId, apiKey: 'demo-test' }, name));
const store = clientDb(clients[0]);
connectFirestoreEmulator(store, host.split(':')[0], Number(host.split(':')[1]));
const port = process.env.OFFLINE_TEST_PORT || '3177';
assert.match(port, /^\d{4,5}$/);
const origin = 'http://127.0.0.1:' + port;
const base = origin + '/api/';
let server: ChildProcess;
const passwords: string[] = [];
const ids: string[] = [],
  tokens: string[] = [];
async function call(actor: number, path: string, body?: object, status = 200) {
  const res = await fetch(base + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + tokens[actor], 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const txt = await res.text();
  assert.equal(res.status, status, path + ' ' + txt.slice(0, 140));
  return res.ok ? JSON.parse(txt) : null;
}
before(async () => {
  for (const c of clients) {
    const email = c.name + Date.now() + '@example.test',
      password = crypto.randomUUID();
    passwords.push(password);
    ids.push((await getAuth(app).createUser({ email, password, emailVerified: true })).uid);
    const a = clientAuth(c);
    connectAuthEmulator(a, 'http://' + authHost, { disableWarnings: true });
    tokens.push(await (await signInWithEmailAndPassword(a, email, password)).user.getIdToken());
  }
  await db.doc('admins/' + ids[2]).set({ uid: ids[2] });
  await db
    .doc('serviceProviders/cleaning')
    .set({ id: 'cleaning', ownerId: ids[1], destinationId: 'phuket', approvalStatus: 'approved', priceAmount: 100 });
  server = spawn('node', ['--import', 'tsx', 'server.ts'], {
    env: {
      ...process.env,
      PORT: port,
      NODE_ENV: 'production',
      LEDGER_PROJECT_ID: projectId,
      PAYMENT_SIGNING_SECRET: crypto.randomUUID(),
      STRIPE_SECRET_KEY: '',
      ALLOW_SIMULATED_PAYMENTS: 'false',
    },
    stdio: 'inherit',
  });
  for (let j = 0; j < 70; j++) {
    if (
      await fetch(origin + '/readyz')
        .then((r) => r.ok)
        .catch(() => false)
    )
      return;
    await new Promise((r) => setTimeout(r, 300));
  }
  throw Error('Ledger unavailable');
});
after(async () => {
  server?.kill();
  await Promise.all(clients.map((c) => close(c)));
  await deleteApp(app);
});
async function order() {
  const paymentMethod = 'manager_invoice';
  const quote = await call(0, 'payments/session', { amountUsd: 100, paymentMethod, itemTitle: 'Cleaning' });
  const sessionId = quote.sessionId,
    ticketId = 't_' + sessionId,
    invoiceId = 'i_' + sessionId;
  const common = {
    userId: ids[0],
    paymentMethod,
    paymentReference: sessionId,
    clientName: 'Demo',
    destinationId: 'phuket',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const batch = writeBatch(store);
  batch.set(doc(store, 'serviceTickets', ticketId), {
    ...common,
    id: ticketId,
    providerId: 'cleaning',
    providerOwnerId: ids[1],
    providerName: 'Demo',
    category: 'cleaning',
    price: 100,
    quantity: 1,
    status: 'pending',
    dateScheduled: '2027-07-01',
  });
  batch.set(doc(store, 'invoices', invoiceId), {
    ...common,
    id: invoiceId,
    payeeId: ids[1],
    amount: 100,
    platformCommission: 12,
    providerPayout: 88,
    status: 'unpaid',
    billingType: 'service',
    verticalKey: 'local_service',
    referenceId: ticketId,
    dateCreated: '2027-06-01',
    dueDate: '2027-07-01',
  });
  await batch.commit();
  return {
    invoiceId,
    ticketId,
    receipt: { sessionId, amountUsd: 100, currency: 'USD', cashReceipt: 'R-' + sessionId },
  };
}
async function report() {
  return (await call(2, 'ledger/offline-report')) as OfflineRow[];
}
it('cash collection → service delivery → buyer acceptance → supplier payment, separated by role', async () => {
  const { invoiceId, ticketId, receipt } = await order();
  const confirm = 'ledger/confirm-transfer',
    work = 'ledger/fulfill',
    release = 'ledger/release',
    send = 'ledger/record-payout';
  await call(1, 'ledger/offline-report', undefined, 403);
  await call(0, confirm, receipt, 403);
  await call(2, confirm, receipt);
  assert.equal(offlineSummary(await report()).held, 10000);
  await call(0, release, { invoiceId }, 409);
  await call(1, work, { invoiceId, ticketId, action: 'accept' });
  await call(1, work, { invoiceId, ticketId, action: 'complete' });
  await call(1, release, { invoiceId }, 403);
  await call(0, 'ledger/service-review', { invoiceId, reason: 'Unexpected result' });
  await call(0, release, { invoiceId }, 409);
  assert.equal((await report()).find((r) => r.id === invoiceId)?.state, 'disputed');
  await call(1, 'ledger/resolve-review', { invoiceId, reason: 'Test resolution' }, 403);
  await call(2, 'ledger/resolve-review', { invoiceId, reason: 'Buyer accepted remedy' });
  assert.equal(offlineSummary(await report()).earned, 0);
  await call(0, release, { invoiceId });
  const before = offlineSummary(await report());
  assert.equal(before.due, 8800);
  assert.equal(before.sent, 0);
  const payout = { invoiceId, amountUsd: 88, currency: 'USD', payeeId: ids[1], reference: 'P-' + ticketId };
  await call(1, send, payout, 403);
  await call(2, send, { ...payout, amountUsd: 87 }, 409);
  const results = await Promise.all([call(2, send, payout), call(2, send, payout)]);
  assert.deepEqual(results.map((r) => r.duplicate).sort(), [false, true]);
  await call(2, send, { ...payout, reference: 'other' }, 409);
  const allRows = await report();
  for (const row of allRows.filter((r) => r.session === 'checkout_synthetic')) assert.equal(row.state, 'review');
  const rows = allRows.filter((r) => r.id === invoiceId);
  assert.deepEqual(offlineSummary(rows), {
    cash: 10000,
    bank: 0,
    refunds: 0,
    gmv: 10000,
    earned: 1200,
    sent: 8800,
    held: 0,
    due: 0,
    review: 0,
  });
  assert.equal(offlineSummary(rows, '2001-01').earned, 0);
  assert.ok(offlineCsv(rows).includes('"88.00"'));
});
it('unpaid cancellation never becomes refund or revenue', async () => {
  const { invoiceId, receipt } = await order();
  await call(1, 'ledger/cancel-unpaid', { invoiceId }, 409);
  await call(0, 'ledger/cancel-unpaid', { invoiceId });
  await call(0, 'ledger/cancel-unpaid', { invoiceId });
  await call(2, 'ledger/confirm-transfer', receipt, 409);
  assert.equal((await report()).find((r) => r.id === invoiceId)?.state, 'cancelled');
});
it('documented refund preserves receipt but excludes commission', async () => {
  const { invoiceId, receipt } = await order();
  await call(2, 'ledger/confirm-transfer', receipt);
  await call(2, 'ledger/refund', { invoiceId, refundReference: 'RF-' + invoiceId });
  const r = offlineSummary((await report()).filter((r) => r.id === invoiceId));
  assert.equal(r.refunds, 10000);
  assert.equal(r.cash, 10000);
  assert.equal(r.earned, 0);
});

if (process.env.OFFLINE_CHROMIUM)
  it('Chromium checkout modules → real cashier desk → held invoice', async () => {
    const { createServer } = await import('vite');
    const { chromium } = await import('playwright');
    const vite = await createServer({
      server: {
        hmr: false,
        watch: null,
        port: 5397,
        host: '127.0.0.1',
        strictPort: true,
        proxy: { '/api': origin },
      },
      plugins: [
        {
          name: 'emulators-only',
          enforce: 'pre',
          transform(code, id) {
            if (id.endsWith('/src/firebase.ts'))
              return (
                code
                  .replace(
                    'initializeApp(firebaseConfig)',
                    "initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})",
                  )
                  .replace(
                    'getFirestore(app, firebaseConfig.firestoreDatabaseId)',
                    "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1'," + host.split(':')[1] + ')',
                  )
                  .replace('getAuth(app);', "getAuth(app);connectAuthEmulator(auth,'http://" + authHost + "');") +
                "\nimport {connectFirestoreEmulator} from 'firebase/firestore';import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';export {signInWithEmailAndPassword};"
              );
          },
        },
      ],
    });
    await vite.listen();
    const browser = await chromium.launch({ executablePath: process.env.OFFLINE_CHROMIUM });
    try {
      const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 768, height: 940 } });
      await page.route('**/*', (r) =>
        new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
      );
      await page.goto('http://127.0.0.1:5397/?lang=ru');
      const login = async (index: number) => {
        const password = passwords[index];
        const { email } = await getAuth(app).getUser(ids[index]);
        await page.evaluate(
          async ({ email, password }) => {
            const f = await import('/src/firebase.ts' as string);
            await f.auth.signOut();
            await f.signInWithEmailAndPassword(f.auth, email, password);
          },
          { email, password },
        );
        await page.waitForTimeout(1400);
      };
      await login(0);
      const session = await page.evaluate(
        async ({ uid, ownerId }) => {
          const { verifyAndConfirmPayment } = await import(
            '/src/components/CheckoutSettlementPanel.tsx' as string
          );
          const { createServiceOrder } = await import('/src/services/firestoreService.ts' as string);
          const q = await verifyAndConfirmPayment({
            grossAmountUsd: 100,
            paymentMethod: 'manager_invoice',
            itemTitle: 'Cleaning',
          });
          await createServiceOrder({
            provider: {
              id: 'cleaning',
              ownerId,
              priceAmount: 100,
              category: 'cleaning',
              name: 'Demo',
              destinationId: 'phuket',
            },
            dateScheduled: '2027-07-07',
            profile: { name: 'Buyer' },
            userId: uid,
            ...q,
          });
          return q.paymentReference;
        },
        { uid: ids[0], ownerId: ids[1] },
      );
      await login(2);
      await page.goto('http://127.0.0.1:5397/?lang=ru&tab=consoles&role=admin');
      await consoleMenu(page).selectOption('finance');
      await page.getByPlaceholder('Счёт, заказ, поставщик, статус или код платежа').fill(session);
      await page.getByRole('button', { name: 'Сверить поступление' }).click();
      const form = page.locator('form:has(input[name="reference"])');
      await form.locator('input[name="amount"]').fill('100');
      await form.locator('input[name="reference"]').fill('C-' + session);
      await form.locator('input[type="checkbox"]').check();
      await form.getByRole('button', { name: 'Зарегистрировать' }).click();
      await page.getByText('Получено, удержано', { exact: false }).first().waitFor();
      assert.equal((await report()).find((r) => r.session === session)?.state, 'held');
    } finally {
      await browser.close();
      await vite.close();
    }
  });

it('different UTC accounting periods for collection, release and payout', () => {
  const row = {state:'sent',rail:'bank_wire',received:'2026-01-31T23:59:59Z',released:'2026-02-01T00:00:01Z',
    returned:'',sent:'2026-03-10T00:00:00Z',amount:10000,fee:1200,net:8800} as OfflineRow;
  assert.equal(offlineSummary([row],'2026-01').bank,10000);
  assert.equal(offlineSummary([row],'2026-01').earned,0);
  assert.equal(offlineSummary([row],'2026-02').earned,1200);
  assert.equal(offlineSummary([row],'2026-02').sent,0);
  assert.equal(offlineSummary([row],'2026-03').sent,8800);
});

async function queuedPayout() {
  const { invoiceId, ticketId, receipt } = await order();
  await call(2, 'ledger/confirm-transfer', receipt);
  await call(1, 'ledger/fulfill', { invoiceId, ticketId, action: 'accept' });
  await call(1, 'ledger/fulfill', { invoiceId, ticketId, action: 'complete' });
  await call(0, 'ledger/release', { invoiceId });
  return { invoiceId, amountUsd: 88, currency: 'USD', payeeId: ids[1], reference: 'WIRE-' + ticketId };
}

it('reference integrity: malformed payout numbers cannot claim a document', async () => {
  const payment = await queuedPayout();
  for (const reference of ['A  B', 'aß23', '=INVALID', 'A'.repeat(129)]) {
    await call(2, 'ledger/record-payout', { ...payment, reference }, 409);
  }
  assert.equal((await db.doc('payouts/' + payment.invoiceId).get()).get('status'), 'queued');
  const sent = await call(2, 'ledger/record-payout', payment);
  assert.equal(sent.duplicate, false);
  const retry = { ...payment, reference: payment.reference.toLowerCase().replace('-', ' - ') };
  assert.equal((await call(2, 'ledger/record-payout', retry)).duplicate, true);
  const second = await queuedPayout();
  await call(2, 'ledger/record-payout', { ...retry, invoiceId: second.invoiceId }, 409);
  await call(2, 'ledger/record-payout', second);
});

it('reference integrity: altered receipt prevents payout and removes the invoice from totals', async () => {
  const payment = await queuedPayout();
  const inv = await db.doc('invoices/' + payment.invoiceId).get();
  const proof = db.doc('auditLog/' + inv.get('confirmationId'));
  await proof.update({ reference: 'OTHER-PROOF' });
  assert.equal((await report()).find(row => row.id === payment.invoiceId)?.state, 'review');
  await call(2, 'ledger/record-payout', payment, 409);
});

it('reference integrity: tampered refund proof does not qualify as a reconciled return', async () => {
  const { invoiceId, receipt } = await order();
  await call(2, 'ledger/confirm-transfer', receipt);
  await call(2, 'ledger/refund', { invoiceId, refundReference: 'RF-' + invoiceId });
  await db.doc('auditLog/refund_' + invoiceId).update({ reference: receipt.cashReceipt });
  assert.equal((await report()).find(row => row.id === invoiceId)?.state, 'review');
});

it('reference integrity: corrupted disbursement cannot pass as an idempotent retry or sent money', async () => {
  const payment = await queuedPayout();
  await call(2, 'ledger/record-payout', payment);
  const payout = await db.doc('payouts/' + payment.invoiceId).get();
  await db.doc('offlineDisbursements/' + payout.get('disbursementId')).update({ reference: 'OTHER-DOC' });
  assert.equal((await report()).find(row => row.id === payment.invoiceId)?.state, 'review');
  await call(2, 'ledger/record-payout', payment, 409);
});

it('86 buyer dispute atomically freezes a queued item, adjusts once and resumes only after staff review', async () => {
  const payout = await queuedPayout(),
    invoiceId = payout.invoiceId;
  const change = 'ledger/adjust-payout',
    send = 'ledger/record-payout';
  const hold = { invoiceId, version: 0, action: 'hold', reason: 'Item damaged' };
  await call(0, change, hold);
  await call(2, send, payout, 409);
  const partial = {
    invoiceId,
    version: 1,
    action: 'partial',
    currency: 'USD',
    amountUsd: 20,
    feeReductionUsd: 2.4,
    reference: 'Credit-' + invoiceId,
    reason: 'Agreed reduction',
  };
  await call(1, change, partial, 403);
  await call(2, change, { ...partial, feeReductionUsd: 21 }, 409);
  await call(2, change, { ...partial, amountUsd: 100 }, 409);
  await call(2, change, { ...partial, amountUsd: 20.001 }, 400);
  const attempts = await Promise.all([call(2, change, partial), call(2, change, partial)]);
  assert.deepEqual(attempts.map((x) => x.duplicate).sort(), [false, true]);
  await call(2, change, { ...partial, reference: 'Other-' + invoiceId }, 409);
  await call(2, change, { ...partial, version: 2, reference: 'Other-' + invoiceId }, 409);
  const resume = { invoiceId, version: 2, reason: 'Approved correction', action: 'resume' };
  await call(1, change, resume, 403);
  await call(2, change, { ...resume, version: 1 }, 409);
  const row = async () => (await report()).find((x) => x.id === invoiceId)!;
  assert.equal((await row()).payoutBlocked, true);
  await call(2, change, resume);
  await call(2, send, payout, 409);
  await call(2, send, { ...payout, amountUsd: 70.4, version: 3, reference: partial.reference }, 409);
  await call(2, send, { ...payout, amountUsd: 70.4, version: 3 });
  await call(0, change, { ...hold, version: 3 }, 409);
  const r = await row();
  assert.equal(r.state, 'sent');
  assert.deepEqual(offlineSummary([r]), {
    cash: 10000,
    bank: 0,
    refunds: 2000,
    gmv: 8000,
    earned: 960,
    sent: 7040,
    held: 0,
    due: 0,
    review: 0,
  });
  const later = { ...r, returned: '2026-03-01', released: '2026-02-01' };
  assert.equal(offlineSummary([later], '2026-02').earned, 1200);
  assert.equal(offlineSummary([later], '2026-03').earned, -240);
  await db.doc('auditLog/partial_' + invoiceId).update({ amountUsd: 5 });
  assert.equal((await row()).state, 'review');
});

it('87 disputed, cancelled or unprovided slots cannot be paid; verified recovery preserves original transfer',async()=>{
 const payout=await queuedPayout(), invoiceId=payout.invoiceId;
 const slot=db.collection('slotReservations').doc();
 await db.doc('invoices/'+invoiceId).update({slotReservationId:slot.id});
 for(const status of ['disputed','cancelled','not_provided','confirmed']){
   await slot.set({invoiceId,status});
   await call(2,'ledger/record-payout',payout,409);
   assert.equal((await report()).find(x=>x.id===invoiceId)?.payoutBlocked,true);
 }
 await slot.update({status:'completed'});
 await call(2,'ledger/record-payout',payout);
 const endpoint='ledger/adjust-payout';
 const recovery={invoiceId,action:'recover',reason:'Supplier settled',version:0,currency:'USD',amountUsd:100,feeReductionUsd:12,supplierAmountUsd:88,reference:'refund-'+invoiceId,supplierReference:'recovery-'+invoiceId};
 await call(0,endpoint,recovery,403);
 await call(2,endpoint,{...recovery,supplierAmountUsd:87},400);
 await call(2,endpoint,{...recovery,supplierReference:recovery.reference},400);
 await call(2,endpoint,{...recovery,supplierReference:payout.reference},409);
 assert.equal((await call(2,endpoint,recovery)).duplicate,false);
 assert.equal((await call(2,endpoint,recovery)).duplicate,true);
 const r=(await report()).find(x=>x.id===invoiceId)!;
 assert.equal(r.state,'sent');
 assert.equal(r.recoveryAmount,8800);
 assert.equal((await db.doc('payouts/'+invoiceId).get()).get('amountUsd'),88);
 assert.deepEqual(offlineSummary([r]),{cash:10000,bank:0,refunds:10000,gmv:0,earned:0,sent:0,held:0,due:0,review:0});
 const key=(await db.doc('invoices/'+invoiceId).get()).get('recoveryId');
 await db.doc('auditLog/'+key).update({amountCents:8700});
 assert.equal((await report()).find(x=>x.id===invoiceId)?.state,'review');
});
it('the platform owner closes an order on a company listing alone, and nobody else can', async () => {
  const company = init({ projectId, apiKey: 'demo-test' }, 'company');
  const listing = db.doc('serviceProviders/cleaning');
  const previous = ids[1], previousToken = tokens[1];
  try {
    const email = BOOTSTRAPPED_ADMIN_EMAIL, password = crypto.randomUUID();
    ids[1] = (await getAuth(app).createUser({ email, password, emailVerified: true })).uid;
    const a = clientAuth(company);
    connectAuthEmulator(a, 'http://' + authHost, { disableWarnings: true });
    tokens[1] = await (await signInWithEmailAndPassword(a, email, password)).user.getIdToken();
    await listing.update({ ownerId: ids[1] });
    const { invoiceId, ticketId, receipt } = await order();
    const own = { invoiceId, companyOwned: true }, release = 'ledger/release';
    await call(1, release, own, 409);
    await call(2, 'ledger/confirm-transfer', receipt);
    await call(1, release, own, 409);
    await call(1, 'ledger/fulfill', { invoiceId, ticketId, action: 'accept' });
    await call(1, 'ledger/fulfill', { invoiceId, ticketId, action: 'complete' });
    await call(1, release, { invoiceId }, 403);
    await listing.update({ partnerId: 'prt_other' });
    await call(1, release, own, 409);
    await listing.update({ partnerId: FieldValue.delete() });
    assert.equal((await call(1, release, own)).retained, true);
    const row = (await report()).find((r) => r.id === invoiceId)!;
    assert.equal(row.state, 'closed');
    assert.equal(row.retained, 8800);
    assert.equal(offlineSummary([row]).due, 0);
    assert.equal((await db.doc('payouts/' + invoiceId).get()).get('status'), 'retained');
    assert.equal((await db.doc('auditLog/retained_' + invoiceId).get()).get('by'), ids[1]);
    assert.equal((await call(1, release, own)).retained, true, 'repeating is harmless');
    await call(2, 'ledger/record-payout', { invoiceId, amountUsd: 88, currency: 'USD', payeeId: ids[1], reference: 'P-own' }, 409);
    // The guest accepted first: the queued payout is closed the same way.
    const second = await order();
    await call(2, 'ledger/confirm-transfer', second.receipt);
    for (const action of ['accept', 'complete']) await call(1, 'ledger/fulfill', { invoiceId: second.invoiceId, ticketId: second.ticketId, action });
    await call(0, release, { invoiceId: second.invoiceId });
    assert.equal((await call(1, release, { invoiceId: second.invoiceId, companyOwned: true })).retained, true);
  } finally {
    ids[1] = previous;
    tokens[1] = previousToken;
    await listing.update({ ownerId: previous });
    await close(company);
  }
});
