/**
 * End-to-end check of the server settlement ledger against the Firebase emulators.
 * Run: npm run test:ledger
 */
import { request } from 'node:http';
import { createHmac } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const PORT = Number(process.env.LEDGER_TEST_PORT || 3100);
const BASE = `http://127.0.0.1:${PORT}`;
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const app = initializeApp({ projectId: 'demo-onestop' }, 'ledger-test');
const db = getFirestore(app);
let server: ChildProcess;
const WEBHOOK_SECRET = 'whsec_test_0123456789';
let idToken = '';
let uid = '';

async function waitFor(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`server did not start: ${url}`);
}

async function post(path: string, body: unknown) {
  const send = () => fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
  let res = await send();
  // The shared emulator IP can exhaust the 30/min quota in any suite.
  if (path === '/api/payments/session' && res.status === 429) {
    await res.body?.cancel();
    await new Promise(resolve => setTimeout(resolve, 61_000));
    res = await send();
  }
  return { status: res.status, json: (await res.json()) as Record<string, any> };
}

async function reserve(amountUsd: number, invoiceAmount: number) {
  const session = await post('/api/payments/session', { amountUsd, paymentMethod: 'card', itemTitle: 'Villa' });
  assert.equal(session.status, 200, JSON.stringify(session.json));
  const sessionId = session.json.sessionId as string;
  const bookingId = `bk_${sessionId.slice(-8)}`;
  const fee = Math.round(invoiceAmount * 8) / 100;
  await db.doc(`bookings/${bookingId}`).set({ id: bookingId, userId: uid, stayId: 'stay_1', stayOwnerId: 'owner_1', destinationId: 'phuket', durationMonths: 1, durationUnit: 'months', monthlyRate: 1000, totalAmount: invoiceAmount, verticalKey: 'long_term_rental', platformCommission: fee, providerPayout: invoiceAmount - fee, status: 'pending', paymentMethod: 'card', paymentReference: sessionId, createdAt: new Date() });
  await db.doc(`invoices/inv_${bookingId}`).set({ id: `inv_${bookingId}`, userId: uid, payeeId: 'owner_1', destinationId: 'phuket', amount: invoiceAmount, status: 'unpaid', referenceId: bookingId, billingType: 'rental', paymentMethod: 'card', verticalKey: 'long_term_rental', platformCommission: fee, providerPayout: invoiceAmount - fee, paymentReference: sessionId });
  return { sessionId, bookingId };
}

before(async () => {
  const email = `guest${Date.now()}@example.com`;
  const signUp = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }),
  }).then((r) => r.json() as Promise<{ localId: string }>);
  uid = signUp.localId;
  await getAuth(app).updateUser(uid, { emailVerified: true });
  const signIn = await fetch(`http://${AUTH_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'secret123', returnSecureToken: true }),
  }).then((r) => r.json() as Promise<{ idToken: string }>);
  idToken = signIn.idToken;
  await db.doc('stays/stay_1').set({ id: 'stay_1', pricePerMonth: 1000, pricePerNight: 60, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved' });

  server = spawn('npx', ['tsx', 'server.ts'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'production',
      LEDGER_PROJECT_ID: 'demo-onestop',
      PAYMENT_SIGNING_SECRET: 'test-signing-secret-0123456789abcdef',
      ALLOW_SIMULATED_PAYMENTS: 'true',
      STRIPE_SECRET_KEY: '',
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      BANK_WIRE_BANK_NAME: 'Demo', BANK_WIRE_SWIFT: 'TESTSWFT',
      BANK_WIRE_ACCOUNT_NAME: 'Demo', BANK_WIRE_ACCOUNT_NUMBER: 'TEST0000',
    },
    stdio: 'inherit',
    detached: true,
  });
  await waitFor(`${BASE}/api/ledger/status`);
});

after(async () => {
  if (server?.pid) process.kill(-server.pid, 'SIGTERM');
  await deleteApp(app);
});

describe('server ledger', () => {
  it('reports server-enforced mode and publishes the rules flag', async () => {
    const status = await fetch(`${BASE}/api/ledger/status`).then((r) => r.json());
    assert.equal(status.serverEnforced, true);
    assert.equal((await db.doc('appMeta/ledger').get()).data()?.serverEnforced, true);
  });

  it('includes the 501st approved project and excludes pending ones in sitemap', async () => {
    const batch = db.batch();
    for (let i = 0; i < 500; i++) {
      batch.set(db.doc(`properties/seo_${i}`), { approvalStatus: 'approved' });
    }
    await batch.commit();
    await db.doc('properties/seo_z').set({ approvalStatus: 'approved' });
    await db.doc('properties/seo_pending').set({ approvalStatus: 'pending' });
    const xml = await fetch(`${BASE}/sitemap.xml`).then(r => r.text());
    const ids = [...xml.matchAll(/project=(seo_\w+)/g)].map(m => m[1]);
    assert.equal(ids.length, 501);
    assert.equal(new Set(ids).size, 501);
    assert.ok(ids.includes('seo_z') && !ids.includes('seo_pending'));
  });

  it('waits for actual invoices even for a one dollar quote', async () => {
    const session = await post('/api/payments/session', { amountUsd: 1, paymentMethod: 'card', itemTitle: 'Small item' });
    assert.equal(session.status, 200);
    const { sessionId } = session.json;
    const result = await post('/api/ledger/settle', { sessionId });
    assert.equal(result.json.state, 'incomplete');
    assert.equal((await db.doc(`paymentSessions/${sessionId}`).get()).get('status'), 'open');
  });

  it('refuses to open a payment session without sign-in', async () => {
    const res = await fetch(`${BASE}/api/payments/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountUsd: 1000, paymentMethod: 'card' }),
    });
    assert.equal(res.status, 401);
  });

  it('settles a correctly priced reservation into escrow and notifies the guest', async () => {
    const { sessionId, bookingId } = await reserve(1000, 1000);
    const settled = await post('/api/ledger/settle', { sessionId });
    assert.equal(settled.json.state, 'escrow', JSON.stringify(settled.json));
    assert.equal((await db.doc(`invoices/inv_${bookingId}`).get()).data()?.status, 'escrow');
    assert.equal((await db.doc(`bookings/${bookingId}`).get()).data()?.status, 'escrow');
    assert.equal((await db.doc(`users/${uid}/notifications/pay_inv_${bookingId}`).get()).exists, true);
  });

  it('sends an underpriced reservation to manual review instead of escrow', async () => {
    const { sessionId, bookingId } = await reserve(100, 100);
    const settled = await post('/api/ledger/settle', { sessionId });
    assert.equal(settled.json.state, 'review');
    const inv = (await db.doc(`invoices/inv_${bookingId}`).get()).data();
    assert.equal(inv?.status, 'unpaid');
    assert.equal(inv?.reviewRequired, true);
  });

  it('holds forged payee, owner, destination or reference bindings for review instead of escrow', async () => {
    const forgeries: Array<[string, (booking: FirebaseFirestore.DocumentReference, invoice: FirebaseFirestore.DocumentReference) => Promise<unknown>]> = [
      ['invoice payee redirected', (_b, inv) => inv.update({ payeeId: 'attacker' })],
      ['booking owner forged', (b) => b.update({ stayOwnerId: 'attacker' })],
      ['booking destination forged', (b) => b.update({ destinationId: 'balmora' })],
      ['invoice destination forged', (_b, inv) => inv.update({ destinationId: 'balmora' })],
      ['listing unapproved', () => db.doc('stays/stay_1').update({ approvalStatus: 'pending' })],
      ['unknown order reference', (_b, inv) => inv.update({ referenceId: 'bk_missing' })],
      ['another session reference', (b) => b.update({ paymentReference: 'chk_other' })],
      ['forged payment method', (b) => b.update({ paymentMethod: 'bank_wire' })],
    ];
    for (const [label, forge] of forgeries) {
      await db.doc('stays/stay_1').set({ id: 'stay_1', pricePerMonth: 1000, pricePerNight: 60, ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved' });
      const { sessionId, bookingId } = await reserve(1000, 1000);
      const booking = db.doc(`bookings/${bookingId}`);
      const invoice = db.doc(`invoices/inv_${bookingId}`);
      await forge(booking, invoice);
      const settled = await post('/api/ledger/settle', { sessionId });
      assert.equal(settled.json.state, 'review', label + ': ' + JSON.stringify(settled.json));
      assert.equal((await invoice.get()).get('status'), 'unpaid', label);
      assert.equal((await db.doc(`paymentSessions/${sessionId}`).get()).get('status') !== 'paid', true, label);
    }
  });

  it('does not settle invoices that do not add up to the quoted amount', async () => {
    const { sessionId, bookingId } = await reserve(1000, 400);
    const settled = await post('/api/ledger/settle', { sessionId });
    assert.equal(settled.json.state, 'incomplete');
    const invoice=db.doc('invoices/inv_'+bookingId);
    for (const [amount,state] of [[999.99,'incomplete'],[1000.01,'review'],[1000.001,'review']] as const) {
      await invoice.update({amount});
      assert.equal((await post('/api/ledger/settle',{sessionId})).json.state,state);
      assert.equal((await invoice.get()).get('status'),'unpaid');
    }
  });

  it("will not settle another user's session", async () => {
    const { sessionId } = await reserve(1000, 1000);
    const saved = idToken;
    idToken = 'not-a-token';
    const settled = await post('/api/ledger/settle', { sessionId });
    idToken = saved;
    assert.equal(settled.status, 401);
  });

  async function reserveUnit(opts: { unitId: string; stayId: string; checkInDate: string; days: number; id: string }) {
    const session = await post('/api/payments/session', { amountUsd: 600, paymentMethod: 'card', itemTitle: 'Condo' });
    const sessionId = session.json.sessionId as string;
    const bookingId = `bk_${opts.id}`;
    await db.doc(`bookings/${bookingId}`).set({
      id: bookingId, userId: uid, stayId: opts.stayId, stayOwnerId: 'owner_1', destinationId: 'phuket', unitId: opts.unitId, durationMonths: opts.days, durationUnit: 'days',
      monthlyRate: 200, totalAmount: 600, verticalKey: 'short_term_rental', platformCommission: 90, providerPayout: 510,
      status: 'pending', paymentMethod: 'card', paymentReference: sessionId, checkInDate: opts.checkInDate, createdAt: new Date(),
    });
    await db.doc(`invoices/inv_${bookingId}`).set({
      id: `inv_${bookingId}`, userId: uid, payeeId: 'owner_1', destinationId: 'phuket', amount: 600, platformCommission: 90, providerPayout: 510,
      verticalKey: 'short_term_rental', paymentMethod: 'card', status: 'unpaid', referenceId: bookingId, billingType: 'rental', paymentReference: sessionId,
    });
    return { sessionId, bookingId };
  }

  it('refuses a 3-night stay in a project without a verified hotel licence', async () => {
    await db.doc('properties/prop_res').set({ id: 'prop_res', ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', legal: { rentalLicense: 'residential_only' } });
    await db.doc('properties/prop_res/unitTypes/ut_res').set({ id: 'ut_res', availableCount: 2 });
    const { sessionId, bookingId } = await reserveUnit({ id: 'res3', stayId: 'prop_res', unitId: 'ut_res', checkInDate: '2027-03-01', days: 3 });
    const settled = await post('/api/ledger/settle', { sessionId });
    assert.equal(settled.json.state, 'review');
    assert.match(String(settled.json.message), /30-day minimum/);
    assert.equal((await db.doc(`invoices/inv_${bookingId}`).get()).data()?.status, 'unpaid');
  });

  it('never upgrades explicit zero inventory to one unit at settlement', async () => {
    await db.doc('properties/prop_zero').set({id:'prop_zero',ownerId:'owner_1',destinationId:'phuket',approvalStatus:'approved',legal:{rentalLicense:'hotel_licensed',reviewedAt:'2026-12-11'}});
    await db.doc('properties/prop_zero/unitTypes/empty').set({id:'empty',availableCount:0});
    const {sessionId,bookingId}=await reserveUnit({id:'emptyStock',stayId:'prop_zero',unitId:'empty',checkInDate:'2027-04-03',days:3});
    const result=await post('/api/ledger/settle',{sessionId});
    assert.equal(result.json.state,'review');
    assert.match(String(result.json.message),/No units left/);
    assert.equal((await db.doc('invoices/inv_'+bookingId).get()).get('status'),'unpaid');
  });

  it('refuses a booking when every unit is already taken for those dates', async () => {
    await db.doc('properties/prop_lic').set({ id: 'prop_lic', ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' } });
    await db.doc('properties/prop_lic/unitTypes/ut_one').set({ id: 'ut_one', availableCount: 1 });
    await db.doc('bookings/bk_taken').set({
      id: 'bk_taken', userId: 'someoneElse', stayId: 'prop_lic', unitId: 'ut_one', durationMonths: 5, durationUnit: 'days',
      status: 'escrow', checkInDate: '2027-04-01', createdAt: new Date(),
    });
    const clash = await reserveUnit({ id: 'clash', stayId: 'prop_lic', unitId: 'ut_one', checkInDate: '2027-04-03', days: 3 });
    const settled = await post('/api/ledger/settle', { sessionId: clash.sessionId });
    assert.equal(settled.json.state, 'review');
    assert.match(String(settled.json.message), /No units left/);
    const free = await reserveUnit({ id: 'free', stayId: 'prop_lic', unitId: 'ut_one', checkInDate: '2027-04-06', days: 2 });
    const ok = await post('/api/ledger/settle', { sessionId: free.sessionId });
    assert.notEqual(ok.json.state, 'review', JSON.stringify(ok.json));
  });
});

describe('server pricing checks', () => {
  async function reserveProject(o: {
    id: string; unitId?: string; count: number; unit: 'months' | 'days'; checkInDate: string;
    amount: number; discount?: number; sessionAmount?: number; split?: { platformCommission: number; providerPayout: number };
  }) {
    const session = await post('/api/payments/session', { amountUsd: o.sessionAmount ?? o.amount, referenceType:o.unit==='days'?'booking_short_stay':undefined, paymentMethod: 'card', itemTitle: 'Unit' });
    assert.equal(session.status, 200, JSON.stringify(session.json));
    const sessionId = session.json.sessionId as string;
    const bookingId = `bk_${o.id}`;
    await db.doc(`bookings/${bookingId}`).set({
      id: bookingId, userId: uid, stayId: 'prop_px', stayOwnerId: 'owner_1', destinationId: 'phuket', ...(o.unitId ? { unitId: o.unitId } : {}), durationMonths: o.count, durationUnit: o.unit,
      monthlyRate: 1, totalAmount: o.amount, verticalKey: o.unit === 'months' || o.count >= 28 ? 'long_term_rental' : 'short_term_rental',
      status: 'pending', paymentMethod: 'card', paymentReference: sessionId, checkInDate: o.checkInDate, createdAt: new Date(),
    });
    const fee = Math.round(o.amount * (o.unit === 'months' || o.count >= 28 ? 8 : 15)) / 100;
    await db.doc(`invoices/inv_${bookingId}`).set({
      id: `inv_${bookingId}`, userId: uid, payeeId: 'owner_1', destinationId: 'phuket', amount: o.amount,
      platformCommission: fee, providerPayout: o.amount - fee, verticalKey: o.unit === 'months' || o.count >= 28 ? 'long_term_rental' : 'short_term_rental',
      ...(o.discount ? { discountAmount: o.discount } : {}), ...(o.split || {}), paymentMethod: 'card',
      status: 'unpaid', referenceId: bookingId, billingType: 'rental', paymentReference: sessionId,
    });
    return sessionId;
  }

  before(async () => {
    await db.doc('properties/prop_px').set({ id: 'prop_px', ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', minPricePerMonth: 1800, minPricePerNight: 90, legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' } });
    await db.doc('properties/prop_px/unitTypes/ut_a').set({ id: 'ut_a', availableCount: 5, pricePerMonth: 2000, pricePerNight: 100 });
  });

  it('sends a long lease priced below the unit\'s listed monthly rate to review, and accepts the listed price', async () => {
    const low = await reserveProject({ id: 'long_low', unitId: 'ut_a', count: 2, unit: 'months', checkInDate: '2027-05-01', amount: 3000 });
    const r1 = await post('/api/ledger/settle', { sessionId: low });
    assert.equal(r1.json.state, 'review', JSON.stringify(r1.json));
    assert.match(String(r1.json.message), /below the listed price/);
    const ok = await reserveProject({ id: 'long_ok', unitId: 'ut_a', count: 2, unit: 'months', checkInDate: '2027-05-01', amount: 4000 });
    const r2 = await post('/api/ledger/settle', { sessionId: ok });
    assert.equal(r2.json.state, 'escrow', JSON.stringify(r2.json));
  });

  it('applies the same check to short stays using the nightly rate', async () => {
    const low = await reserveProject({ id: 'short_low', unitId: 'ut_a', count: 5, unit: 'days', checkInDate: '2027-06-07', amount: 200 });
    assert.equal((await post('/api/ledger/settle', { sessionId: low })).json.state, 'review');
    const ok = await reserveProject({ id: 'short_ok', unitId: 'ut_a', count: 5, unit: 'days', checkInDate: '2027-06-07', amount: 700.25 });
    const row=await db.doc('paymentSessions/'+ok).get();
    assert.equal(row.get('settlementCurrency'),'USD');
    assert.equal(row.get('thbAmount'),22408);
    assert.equal(row.get('thbPerUsd'),32);
    const r = await post('/api/ledger/settle', { sessionId: ok });
    assert.equal(r.json.state, 'escrow', JSON.stringify(r.json));
  });

  it('refuses a discount larger than the promo code on the payment session allows', async () => {
    const sessionId = await reserveProject({ id: 'disc', unitId: 'ut_a', count: 1, unit: 'months', checkInDate: '2027-07-01', amount: 2000, discount: 1500 });
    const r = await post('/api/ledger/settle', { sessionId });
    assert.equal(r.json.state, 'review');
    assert.match(String(r.json.message), /Discount/);
  });

  it('refuses a commission and payout that do not add up to the invoice', async () => {
    const sessionId = await reserveProject({
      id: 'split', unitId: 'ut_a', count: 1, unit: 'months', checkInDate: '2027-08-01', amount: 2000,
      split: { platformCommission: 0, providerPayout: 2400 },
    });
    const r = await post('/api/ledger/settle', { sessionId });
    assert.equal(r.json.state, 'review');
    assert.match(String(r.json.message), /add up/);
  });
});

describe('stripe webhook', () => {
  async function webhook(event: Record<string, unknown>, secret = WEBHOOK_SECRET) {
    const raw = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    const v1 = createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex');
    const res = await fetch(`${BASE}/api/stripe/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${t},v1=${v1}` },
      body: raw,
    });
    return { status: res.status, text: await res.text() };
  }
  const completed = (id: string, sessionId: string, amountCents: number, extra: Record<string, unknown> = {}) => ({
    id, type: 'checkout.session.completed',
    data: { object: { id: 'cs_' + sessionId, metadata: { sessionId, uid }, payment_status: 'paid', amount_total: amountCents, currency: 'usd', payment_intent: 'pi_test_' + sessionId, ...extra } },
  });
  async function open(amount: number, id: string) {
    const session = await post('/api/payments/session', { amountUsd: amount, paymentMethod: 'card', itemTitle: 'Villa' });
    const sessionId = session.json.sessionId as string;
    const bookingId = `bk_${id}`;
    await db.doc(`paymentSessions/${sessionId}`).update({ stripeSessionId: 'cs_' + sessionId, stripeInvoiceIds: ['inv_' + bookingId] });
    const fee = Math.round(amount * 8) / 100;
    await db.doc(`bookings/${bookingId}`).set({ id: bookingId, paymentReference: sessionId, userId: uid, stayId: 'stay_1', stayOwnerId: 'owner_1', destinationId: 'phuket', durationMonths: 1, durationUnit: 'months', monthlyRate: 1000, totalAmount: amount, verticalKey: 'long_term_rental', platformCommission: fee, providerPayout: amount - fee, status: 'pending', paymentMethod: 'card', createdAt: new Date() });
    await db.doc(`invoices/inv_${bookingId}`).set({ id: `inv_${bookingId}`, userId: uid, payeeId: 'owner_1', destinationId: 'phuket', amount, platformCommission: fee, providerPayout: amount - fee, verticalKey: 'long_term_rental', paymentMethod: 'card', status: 'unpaid', referenceId: bookingId, billingType: 'rental', paymentReference: sessionId });
    return { sessionId, bookingId };
  }

  it('rejects a bad signature', async () => {
    const { sessionId } = await open(1000, 'wh_sig');
    const r = await webhook(completed('evt_sig_' + sessionId, sessionId, 100000), 'whsec_wrong');
    assert.equal(r.status, 400);
  });

  it('moves a fully paid session to escrow once, and ignores a replayed event', async () => {
    const { sessionId, bookingId } = await open(1000, 'wh_ok');
    const status = () => post('/api/ledger/checkout-status', {sessionId});
    assert.equal((await status()).json.state, 'pending');
    const first = await webhook(completed('evt_ok_1_' + sessionId, sessionId, 100000));
    assert.equal(first.status, 200);
    assert.match(first.text, /"outcome":"escrow"/);
    assert.equal((await status()).json.state, 'escrow');
    assert.equal((await db.doc(`invoices/inv_${bookingId}`).get()).data()?.status, 'escrow');
    assert.equal((await db.doc(`paymentSessions/${sessionId}`).get()).data()?.stripePaymentIntent, 'pi_test_' + sessionId);
    const again = await webhook(completed('evt_ok_1_' + sessionId, sessionId, 100000));
    assert.match(again.text, /"outcome":"duplicate"/);
  });

  it('routes signed disputes to an admin-only paginated queue and blocks release', async () => {
    const {sessionId,bookingId} = await open(1000,'wh_disputed');
    const invoiceId = 'inv_' + bookingId;
    const response = await webhook(completed('evt_paid_' + sessionId, sessionId, 100000));
    assert.match(response.text, /"outcome":"escrow"/);
    const id = 'evt_dispute_' + sessionId;
    const event = {id, type:'charge.dispute.created', data:{object:{
      id:'dp_test_1',payment_intent:'pi_test_' + sessionId,amount:100000,currency:'usd',status:'needs_response'
    }}};
    assert.equal((await webhook(event,'bad')).status,400);
    assert.equal((await db.doc('stripeReviews/' + id).get()).exists,false);
    assert.equal((await webhook(event)).status,200);
    assert.equal((await db.doc('invoices/' + invoiceId).get()).get('reviewRequired'),true);
    assert.equal((await post('/api/ledger/release',{invoiceId})).status,409);
    const url = BASE + '/api/ledger/stripe-reviews';
    const get = (suffix='') => fetch(url + suffix,{headers:{Authorization:'Bearer ' + idToken}});
    assert.equal((await fetch(url)).status,401);
    assert.equal((await get()).status,403);
    const admin = db.doc('admins/' + uid);
    await admin.set({active:true});
    try {
      const first = await get();
      assert.equal(first.status,200);
      const row = (await first.json()).items.find((r:{id:string})=>r.id === id);
      assert.equal(row.sessionId,sessionId);
      assert.equal(row.intent,undefined);
      assert.equal((await get('?cursor=invalid')).status,400);
      const next = await get('?cursor=' + id);
      assert.equal(next.status,200);
      assert.ok(!(await next.json()).items.some((r:{id:string})=>r.id === id));
      assert.equal((await post('/api/ledger/refund',{invoiceId})).status,409);
    } finally {await admin.delete();}
  });

  it('does not accept a payment whose amount differs from the invoices', async () => {
    const { sessionId, bookingId } = await open(1000, 'wh_short');
    const r = await webhook(completed('evt_short_' + sessionId, sessionId, 5000));
    assert.match(r.text, /amount_mismatch/);
    const inv = (await db.doc(`invoices/inv_${bookingId}`).get()).data();
    assert.equal(inv?.status, 'unpaid');
    assert.equal(inv?.reviewRequired, true);
  });

  it('releases all 480 permitted nights on expiration', async () => {
    const { sessionId, bookingId } = await open(1000, 'wh_long');
    const batch = db.batch();
    for (let n = 0; n < 480; n++) batch.set(db.doc(`inventoryLocks/long_${n}`), { bookingId });
    await batch.commit();
    const event = { id: 'evt_long_exp_' + sessionId, type: 'checkout.session.expired', data: { object: { id: 'cs_' + sessionId, metadata: { sessionId, uid } } } };
    const result = await webhook(event);
    assert.match(result.text, /"outcome":"released"/);
    assert.equal((await db.collection('inventoryLocks').where('bookingId', '==', bookingId).get()).size, 0);
  });

  it('releases the hold when a checkout session expires', async () => {
    const { sessionId, bookingId } = await open(1000, 'wh_exp');
    const r = await webhook({ id: 'evt_exp_' + sessionId, type: 'checkout.session.expired', data: { object: { id: 'cs_' + sessionId, metadata: { sessionId, uid } } } });
    assert.match(r.text, /"outcome":"released"/);
    assert.equal((await db.doc(`bookings/${bookingId}`).get()).data()?.status, 'cancelled');
  });
});

describe('administrator refund', () => {
  async function escrowed(id: string, viaStripe: boolean) {
    const session = await post('/api/payments/session', { amountUsd: 500, paymentMethod: 'card', itemTitle: 'Villa' });
    const sessionId = session.json.sessionId as string;
    const bookingId = `bk_${id}`;
    await db.doc(`bookings/${bookingId}`).set({ id: bookingId, userId: uid, stayId: 'stay_1', durationMonths: 1, monthlyRate: 500, paymentReference: sessionId, status: 'escrow', paymentMethod: 'card', createdAt: new Date() });
    await db.doc(`invoices/inv_${bookingId}`).set({ id: `inv_${bookingId}`, userId: uid, amount: 500, status: 'escrow', referenceId: bookingId, billingType: 'rental', paymentReference: sessionId });
    await db.doc(`inventoryLocks/stay_1__2027-09-0${id.length % 9}`).set({ resourceId: 'stay_1', slot: '2027-09-01', bookingId, userId: uid });
    if (viaStripe) await db.doc(`paymentSessions/${sessionId}`).update({ stripePaymentIntent: 'pi_test_refund' });
    return { bookingId, invoiceId: `inv_${bookingId}` };
  }

  it('refuses a refund from someone who is not an administrator', async () => {
    const { invoiceId } = await escrowed('rf_guest', false);
    const r = await post('/api/ledger/refund', { invoiceId });
    assert.equal(r.status, 403);
    assert.equal((await db.doc(`invoices/${invoiceId}`).get()).data()?.status, 'escrow');
  });

  it('lets an administrator refund: invoice refunded, booking cancelled, nights released, audit written', async () => {
    await db.doc(`admins/${uid}`).set({ uid, email: 'admin@example.com', createdAt: new Date() });
    const { bookingId, invoiceId } = await escrowed('rf_manual', false);
    const r = await post('/api/ledger/refund', { invoiceId });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.mode, 'manual');
    assert.equal((await db.doc(`invoices/${invoiceId}`).get()).data()?.status, 'refunded');
    assert.equal((await db.doc(`bookings/${bookingId}`).get()).data()?.status, 'cancelled');
    assert.equal((await db.collection('inventoryLocks').where('bookingId', '==', bookingId).get()).size, 0);
    assert.equal((await db.doc(`auditLog/refund_${invoiceId}`).get()).exists, true);
    const again = await post('/api/ledger/refund', { invoiceId });
    assert.equal(again.status, 409, 'a refunded invoice cannot be refunded twice');
  });

  it('refuses a missing, mismatched or completed booking before starting a card refund', async () => {
    await db.doc(`admins/${uid}`).set({ uid, createdAt: new Date() });
    const { invoiceId, bookingId } = await escrowed('rf_link', true);
    const ref = db.doc('bookings/' + bookingId);
    const original = (await ref.get()).data()!;
    for (const patch of [{ userId: 'other' }, { paymentReference: 'other' }, { status: 'completed' }, null]) {
      if (patch) await ref.set({ ...original, ...patch });
      else await ref.delete();
      const r = await post('/api/ledger/refund', { invoiceId });
      assert.equal(r.status, 409);
      assert.equal(r.json.error, 'Booking is no longer refundable');
      const invoice = await db.doc('invoices/' + invoiceId).get();
      assert.equal(invoice.get('status'), 'escrow');
      assert.equal(invoice.get('refundStartedAt'), undefined);
    }
  });

  it('will not mark a card payment refunded when Stripe is not configured', async () => {
    const { invoiceId } = await escrowed('rf_card', true);
    const r = await post('/api/ledger/refund', { invoiceId });
    assert.equal(r.status, 503);
    assert.equal((await db.doc(`invoices/${invoiceId}`).get()).data()?.status, 'escrow');
  });
});

describe('commission authority', () => {
  async function reserve(id: string, o: { amount: number; platformCommission?: number; providerPayout?: number; partnerId?: string; verticalKey?: string; stayId?: string }) {
    const session = await post('/api/payments/session', { amountUsd: o.amount, paymentMethod: 'card', itemTitle: 'Unit' });
    assert.equal(session.status,200,JSON.stringify(session.json.error));
    const sessionId = session.json.sessionId as string;
    const bookingId = `bk_${id}`;
    await db.doc(`bookings/${bookingId}`).set({
      id: bookingId, userId: uid, stayId: o.stayId || 'prop_cm', stayOwnerId: 'owner_1', destinationId: 'phuket', unitId: 'ut_cm', durationMonths: 2, durationUnit: 'months',
      monthlyRate: 1, totalAmount: o.amount, verticalKey: o.verticalKey || 'long_term_rental', status: 'pending', paymentMethod: 'card', paymentReference: sessionId, checkInDate: '2027-05-01', createdAt: new Date(),
    });
    await db.doc(`invoices/inv_${bookingId}`).set({
      id: `inv_${bookingId}`, userId: uid, payeeId: 'owner_1', destinationId: 'phuket', amount: o.amount, status: 'unpaid', referenceId: bookingId, billingType: 'rental',
      paymentMethod: 'card', paymentReference: sessionId, verticalKey: o.verticalKey || 'long_term_rental',
      ...(o.platformCommission !== undefined ? { platformCommission: o.platformCommission, providerPayout: o.providerPayout } : {}),
      ...(o.partnerId ? { partnerId: o.partnerId } : {}),
    });
    return sessionId;
  }

  before(async () => {
    await db.doc('properties/prop_cm').set({ id: 'prop_cm', ownerId: 'owner_1', destinationId: 'phuket', approvalStatus: 'approved', minPricePerMonth: 1000, legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' } });
    await db.doc('properties/prop_cm/unitTypes/ut_cm').set({ id: 'ut_cm', availableCount: 5, pricePerMonth: 2000 });
    await db.doc('partnerAccounts/pa_low').set({ id: 'pa_low', status: 'approved', track: 'property_owner', userId: 'owner_1', destinationId: 'phuket', commissionOverridePct: 2 });
    await db.doc('partnerAccounts/pa_pending').set({ id: 'pa_pending', status: 'pending', track: 'property_owner', userId: 'owner_1', destinationId: 'phuket', commissionOverridePct: 0 });
  });

  it('settles when the platform takes the registry rate (8% for a long stay)', async () => {
    const s = await reserve('c_ok', { amount: 4000, platformCommission: 320, providerPayout: 3680 });
    assert.equal((await post('/api/ledger/settle', { sessionId: s })).json.state, 'escrow');
  });

  it('refuses a commission below the registry rate', async () => {
    const s = await reserve('c_low', { amount: 4000, platformCommission: 40, providerPayout: 3960 });
    const r = await post('/api/ledger/settle', { sessionId: s });
    assert.equal(r.json.state, 'review');
    assert.match(String(r.json.message), /commission is below the 8%/);
  });

  it('honours an approved partner override, but not one from a pending partner', async () => {
    await db.doc('properties/prop_cm').update({ partnerId: 'pa_low' });
    const ok = await reserve('c_partner', { amount: 4000, platformCommission: 80, providerPayout: 3920, partnerId: 'pa_low' });
    assert.equal((await post('/api/ledger/settle', { sessionId: ok })).json.state, 'escrow');
    const bad = await reserve('c_pending', { amount: 4000, platformCommission: 0, providerPayout: 4000, partnerId: 'pa_pending' });
    assert.equal((await post('/api/ledger/settle', { sessionId: bad })).json.state, 'review');
  });

  it('refuses a short stay presented as a long one to get the lower rate', async () => {
    const s = await reserve('c_cat', { amount: 4000, platformCommission: 320, providerPayout: 3680 });
    await db.doc('bookings/bk_c_cat').update({ durationUnit: 'days', durationMonths: 5 });
    const r = await post('/api/ledger/settle', { sessionId: s });
    assert.equal(r.json.state, 'review');
    assert.match(String(r.json.message), /category/);
  });
});

describe('release to partner', () => {
  async function escrowed(id: string) {
    const bookingId = `bk_${uid}_${id}`;
    await db.doc(`invoices/inv_${bookingId}`).set({
      id: `inv_${bookingId}`, userId: uid, payeeId: 'owner_9', amount: 1000, platformCommission: 150, providerPayout: 850,
      status: 'escrow', referenceId: bookingId, billingType: 'rental',
    });
    return `inv_${bookingId}`;
  }

  it('requires matching supplier completion for Stripe rentals', async () => {
    const invoiceId = await escrowed('stripe_rental');
    const inv = db.doc('invoices/' + invoiceId);
    const booking = db.doc('bookings/' + (await inv.get()).get('referenceId'));
    const paymentReference = 'chk_rental';
    await inv.update({paymentReference, settledVia:'stripe',paymentMethod:'card'});
    await booking.set({status:'escrow', paymentReference, userId:uid,stayOwnerId:'owner_9',paymentMethod:'card'});
    const release = () => post('/api/ledger/release',{invoiceId});
    assert.equal((await release()).status,409);
    await booking.update({status:'completed',fulfilledBy:'wrong',fulfilledAt:new Date()});
    assert.equal((await release()).status,409);
    await booking.update({fulfilledBy:'owner_9'});
    assert.equal((await release()).status,200);
  });

  it('blocks Stripe service payout until the provider completes the same paid ticket', async () => {
    const invoiceId = await escrowed('card_job');
    const invoice = db.doc('invoices/' + invoiceId);
    const ticket = db.collection('serviceTickets').doc();
    await invoice.update({billingType:'service', referenceId:ticket.id, paymentReference:'chk_123456', settledVia:'stripe'});
    await ticket.set({status:'pending',userId:uid,providerOwnerId:'owner_9', paymentReference:'chk_123456'});
    const release = () => post('/api/ledger/release',{invoiceId});
    assert.equal((await release()).status,409);
    assert.equal((await db.doc('payouts/' + invoiceId).get()).exists,false);
    await ticket.update({status:'completed',acceptedInvoiceId:invoiceId,fulfilledBy:'owner_9',fulfilledAt:new Date()});
    assert.equal((await release()).status,200);
  });

  it('blocks payout during an unresolved Stripe refund', async () => {
    const invoiceId = await escrowed('refund_pending');
    await db.doc('invoices/' + invoiceId).update({refundStartedAt:new Date()});
    const r = await post('/api/ledger/release',{invoiceId});
    assert.equal(r.status,409);
    assert.equal((await db.doc('payouts/' + invoiceId).get()).exists,false);
  });

  it('lets the payer release funds: invoice paid, payout queued, audit written', async () => {
    const invoiceId = await escrowed('rel_ok');
    const r = await post('/api/ledger/release', { invoiceId });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.payoutUsd, 850);
    assert.equal((await db.doc(`invoices/${invoiceId}`).get()).data()?.status, 'paid');
    const payout = (await db.doc(`payouts/${invoiceId}`).get()).data();
    assert.equal(payout?.status, 'queued');
    assert.equal(payout?.payeeId, 'owner_9');
    assert.equal((await db.doc(`auditLog/release_${invoiceId}`).get()).exists, true);
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 409, 'cannot release twice');
  });

  it('creates a single payout on concurrent release requests', async () => {
    const invoiceId = await escrowed('rel_concurrent');
    const results = await Promise.all([1, 2].map(() => post('/api/ledger/release', { invoiceId })));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    assert.equal((await db.doc(`payouts/${invoiceId}`).get()).get('status'), 'queued');
  });

  it('refuses a release while the invoice is under review', async () => {
    const invoiceId = await escrowed('rel_rev');
    await db.doc(`invoices/${invoiceId}`).update({ reviewRequired: true });
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 409);
  });

  it('refuses a release from someone who is neither the payer nor an administrator', async () => {
    const invoiceId = await escrowed('rel_other');
    await db.doc('admins/' + uid).set({ active: true });
    await db.doc('invoices/' + invoiceId).update({ payeeId: uid });
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 403);
    await db.doc('invoices/' + invoiceId).update({ payeeId: 'owner_9' });
    await db.doc(`invoices/${invoiceId}`).update({ userId: 'somebody_else' });
    await db.doc(`admins/${uid}`).delete();
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 403);
  });
});

describe('platform bank and cash receipts', () => {
  const confirm = '/api/ledger/confirm-transfer';
  async function open(service = true) {
    const paymentMethod = service ? 'manager_invoice' : 'bank_wire';
    const create = () => post('/api/payments/session', { paymentMethod, amountUsd: 100, itemTitle: 'Demo' });
    const session = await create();
    assert.equal(session.status, 200, JSON.stringify(session.json));
    const sessionId = session.json.sessionId as string;
    const invoiceId = 'i_' + sessionId;
    const referenceId = 'o_' + sessionId;
    const listing = db.doc((service ? 'serviceProviders/' : 'stays/') + sessionId);
    const order = db.doc((service ? 'serviceTickets/' : 'bookings/') + referenceId);
    const invoice = db.doc('invoices/' + invoiceId);
    const common = { paymentMethod, paymentReference: sessionId, userId: uid };
    await listing.set({ id: sessionId, ownerId: 'providerx', approvalStatus: 'approved', priceAmount: 100, pricePerMonth: 100 });
    await order.set({ ...common, id: referenceId, status: 'pending', ...(service ?
      { dateScheduled: "2026-12-01", providerId: sessionId, providerOwnerId: 'providerx', quantity: 1, price: 100 } :
      { stayId: sessionId, stayOwnerId: 'providerx', durationMonths: 1, totalAmount: 100 }) });
    const platformCommission = service ? 12 : 8;
    await invoice.set({ ...common, id: invoiceId, amount: 100, status: 'unpaid', referenceId,
      payeeId: 'providerx', billingType: service ? 'service' : 'rental', platformCommission,
      providerPayout: 100 - platformCommission, verticalKey: service ? 'local_service' : 'long_term_rental' });
    const proof = { sessionId, amountUsd: 100, currency: 'USD', ...(service ? { cashReceipt: sessionId } : { bankReference: sessionId }) };
    return { invoiceId, proof, order, invoice, listing };
  }

  it('checks administrator, amount, currency, rail, price, commission and cancellation', async () => {
    const { proof, invoice, listing } = await open();
    assert.equal((await post(confirm, proof)).status, 403);
    await db.doc('admins/' + uid).set({ active: true });
    for (const [change, expected] of [
      [{ currency: 'THB' }, 400], [{ amountUsd: 99 }, 409], [{ amountUsd: 100.001 }, 400],
      [{ cashReceipt: '' }, 400], [{ bankReference: 'wire' }, 400],
      [{ bankReference: 'wire', cashReceipt: undefined }, 409],
    ] as const) assert.equal((await post(confirm, { ...proof, ...change })).status, expected);
    await listing.update({ priceAmount: 101 });
    assert.equal((await post(confirm, proof)).status, 409);
    await listing.update({ priceAmount: 100 });
    await invoice.update({ platformCommission: 1, providerPayout: 99 });
    assert.equal((await post(confirm, proof)).status, 409);
    await invoice.update({ platformCommission: 12, providerPayout: 88, cancelledAt: new Date() });
    assert.equal((await post(confirm, proof)).status, 409);
    assert.equal((await invoice.get()).get('status'), 'unpaid');
  });

  it('records one bank receipt across concurrent retries and requires completed booking', async () => {
    const { invoiceId, proof, invoice, order } = await open(false);
    const results = await Promise.all([post(confirm, proof), post(confirm, proof)]);
    assert.deepEqual(results.map(r => r.json.duplicate).sort(), [false, true], JSON.stringify(results));
    const audit = await db.doc('auditLog/' + (await invoice.get()).get('confirmationId')).get();
    assert.deepEqual(audit.get('invoiceIds'), [invoiceId]);
    assert.equal(audit.get('amount'), 100);
    assert.equal((await order.get()).get('status'), 'escrow');
    const other = await open(false);
    assert.equal((await post(confirm, { ...other.proof, bankReference: proof.sessionId.toUpperCase() })).status, 409);
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 409);
    await order.update({ status: 'completed', fulfilledBy: 'providerx', fulfilledAt: new Date() });
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 200);
  });

  it('serializes receipt retries without accepting a competing session, receipt or amount', async () => {
    await db.doc('admins/' + uid).set({ active: true });
    const first = await open(false);
    const second = await open(false);
    const shared = first.proof.sessionId;
    const contenders = [first, second];
    const results = await Promise.all(contenders.map(item =>
      post(confirm, { ...item.proof, bankReference: shared })));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409], JSON.stringify(results));
    const winner = contenders[results.findIndex(r => r.status === 200)];
    const loser = winner === first ? second : first;
    assert.equal((await loser.invoice.get()).get('status'), 'unpaid');
    assert.equal((await loser.order.get()).get('status'), 'pending');
    const proof = { ...winner.proof, bankReference: shared.toUpperCase() };
    const retries = await Promise.all([
      ...Array.from({length: 8}, () => post(confirm, proof)),
      post(confirm, { ...proof, amountUsd: 99 }),
      post(confirm, { ...proof, bankReference: 'OTHER-' + shared }),
    ]);
    for (const retry of retries.slice(0, 8)) {
      assert.equal(retry.status, 200, JSON.stringify(retry));
      assert.equal(retry.json.duplicate, true);
    }
    assert.deepEqual(retries.slice(8).map(r => r.status), [409, 409]);
    const audits = await db.collection('auditLog').where('sessionId', '==', winner.proof.sessionId).get();
    assert.equal(audits.size, 1);
    assert.deepEqual(audits.docs[0].get('invoiceIds'), [winner.invoiceId]);
    const notifications = await db.collection('users/' + uid + '/notifications')
      .where('referenceId', '==', winner.order.id).get();
    assert.equal(notifications.size, 1);
    assert.equal((await post(confirm, { ...loser.proof, bankReference: 'OTHER-' + shared })).status, 200);
  });

  it('holds cash until the right provider completes the accepted job', async () => {
    const { invoiceId, proof, order } = await open();
    const r = await post(confirm, proof);
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 409);
    await order.update({ status: 'completed', fulfilledBy: 'providerx', fulfilledAt: new Date() });
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 409);
    await order.update({ acceptedInvoiceId: invoiceId });
    assert.equal((await post('/api/ledger/release', { invoiceId })).status, 200);
  });

  it('requires distinct refund documentation and cancels pending jobs atomically', async () => {
    const { invoiceId, proof, order } = await open();
    assert.equal((await post(confirm, proof)).status, 200);
    assert.equal((await post('/api/ledger/refund', { invoiceId })).status, 400);
    const refundReference = 'REF-' + proof.sessionId;
    assert.equal((await post('/api/ledger/refund', { invoiceId, refundReference })).status, 200);
    assert.equal((await order.get()).get('status'), 'cancelled');
    const next = await open();
    assert.equal((await post(confirm, next.proof)).status, 200);
    assert.equal((await post('/api/ledger/refund', { invoiceId: next.invoiceId, refundReference })).status, 409);
    assert.equal((await next.order.get()).get('status'), 'pending');
    assert.equal((await post('/api/ledger/settle', { sessionId: proof.sessionId })).json.state, 'review');
    await next.order.update({ status: 'completed', acceptedInvoiceId: next.invoiceId });
    const reviewedRefund = { invoiceId: next.invoiceId, refundReference: 'REV-' + next.proof.sessionId };
    assert.equal((await post('/api/ledger/refund', reviewedRefund)).status, 409);
    await next.invoice.update({ serviceReviewResolvedAt: new Date(), reviewRequired: false });
    assert.equal((await post('/api/ledger/refund', reviewedRefund)).status, 200);
    assert.equal((await next.order.get()).get('status'), 'completed');
  });
});

it('production readiness closes after loss of ledger enforcement and reopens after restoration', async () => {
  const flag = db.doc('appMeta/ledger');
  const delay = () => new Promise(resolve => setTimeout(resolve, 5100));
  const readiness = async () => (await fetch(BASE + '/readyz')).status;
  assert.equal(await readiness(),200);
  try {
    await flag.update({serverEnforced:false});
    await delay();
    assert.equal(await readiness(),503);
    assert.equal((await post('/api/payments/session',{amountUsd:100,paymentMethod:'manager_invoice'})).status,503);
    const config = await (await fetch(BASE + '/api/public-config')).json();
    assert.equal(config.paymentRails.managerInvoice,false);
    assert.equal(config.paymentRails.bankWire,null);
    assert.equal(config.paymentRails.directSupplier,false);
  } finally {
    await flag.update({serverEnforced:true});
  }
  await delay();
  assert.equal(await readiness(),200);
});

describe('offline marketplace fulfillment and payout', () => {
  // Seed only the reservation/invoice boundary. All money and delivery state
  // changes below go through the running API with three separate identities.
  async function actor(role: string) {
    const email = role + Date.now() + '@example.test';
    const password = 'synthetic-password';
    const user = await getAuth(app).createUser({ email, password, emailVerified: true });
    const signIn = await fetch(
      'http://' + AUTH_HOST + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    assert.equal(signIn.status, 200);
    const token = (await signIn.json()).idToken;
    assert.ok(token);
    return {
      uid: user.uid,
      async call(path: string, body?: unknown, expected = 200) {
        const request = () => fetch(BASE + '/api/' + path, {
          method: body === undefined ? 'GET' : 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify(body),
        });
        let response = await request();
        // Respect the same 30/minute limit as the preceding bank receipt cases.
        if (path === 'payments/session' && response.status === 429) {
          await response.text();
          await new Promise((resolve) => setTimeout(resolve, 61_000));
          response = await request();
        }
        const text = await response.text();
        assert.equal(
          response.status,
          expected,
          role + ' ' + path + ' HTTP ' + response.status + ' ' + text.slice(0, 180),
        );
        return response.ok ? JSON.parse(text) : undefined;
      },
    };
  }
  type Actor = Awaited<ReturnType<typeof actor>>;
  let buyer: Actor, supplier: Actor, cashier: Actor;
  before(async () => {
    assert.match(AUTH_HOST, /^(localhost|127\.0\.0\.1):\d+$/);
    assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/);
    [buyer, supplier, cashier] = await Promise.all(['buyer', 'supplier', 'cashier'].map(actor));
    await db.doc('admins/' + cashier.uid).create({ active: true });
  });

  const cases = [
    { source: 'stays', kind: 'monthly', qty: 1, fee: 8 },
    { source: 'properties', kind: 'nightly', qty: 2, fee: 15 },
    { source: 'charters', kind: 'daily', qty: 2, fee: 18 },
    { source: 'charters', kind: 'weekly', qty: 7, fee: 18 },
    { source: 'catalogOfferings', kind: 'experiences', qty: 2, fee: 14 },
    { source: 'catalogOfferings', kind: 'mobility', qty: 2, fee: 11 },
    { source: 'catalogOfferings', kind: 'custom', qty: 2, fee: 9 },
    { source: 'catalogOfferings', kind: 'services', qty: 2, fee: 13 },
  ];
  for (const { source, kind, qty, fee } of cases) {
    it(kind + ' confirms USD 100, verifies delivery and records exactly one payout', async () => {
      const service = kind === 'services';
      const paymentMethod = 'bank_wire';
      const { sessionId } = await buyer.call('payments/session', {
        paymentMethod,
        amountUsd: 100,
        itemTitle: kind,
      });
      assert.match(sessionId, /^chk_/);
      const invoiceId = 'inv_' + sessionId,
        referenceId = 'job_' + sessionId;
      const payeeId = supplier.uid;
      const common = { paymentMethod, paymentReference: sessionId, userId: buyer.uid };
      const verticalKey = service
        ? 'local_service'
        : kind === 'monthly'
          ? 'long_term_rental'
          : kind === 'nightly'
            ? 'short_term_rental'
            : 'experience_charter';
      const order = db.doc((service ? 'serviceTickets/' : 'bookings/') + referenceId);
      const batch = db.batch();
      if (source === 'catalogOfferings')
        batch.create(db.doc('catalogVerticals/' + sessionId), {
          id: sessionId,
          isActive: true,
          group: kind,
          commissionRate: fee / 100,
        });
      batch.create(db.doc(source + '/' + sessionId), {
        id: sessionId,
        ownerId: payeeId,
        approvalStatus: 'approved',
        ...(source === 'catalogOfferings'
          ? { priceAmount: 50, verticalId: sessionId }
          : source === 'charters'
            ? { pricePerDay: 50, pricePerWeek: 100 }
            : source === 'properties'
              ? { minPricePerNight: 50, legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' } }
              : { pricePerMonth: 100 }),
      });
      batch.create(order, {
        ...common,
        id: referenceId,
        status: 'pending',
        ...(service
          ? { dateScheduled: "2026-12-01", providerId: sessionId, providerOwnerId: payeeId, quantity: qty, price: 100 }
          : {
              stayId: sessionId,
              stayOwnerId: payeeId,
              durationMonths: qty,
              durationUnit: kind === 'monthly' ? 'months' : 'days',
              checkInDate: '2026-12-01',
              totalAmount: 100,
            }),
      });
      batch.create(db.doc('invoices/' + invoiceId), {
        ...common,
        id: invoiceId,
        amount: 100,
        status: 'unpaid',
        referenceId,
        payeeId,
        billingType: service ? 'service' : 'rental',
        verticalKey,
        platformCommission: fee,
        providerPayout: 100 - fee,
      });
      await batch.commit();

      const proof = { sessionId, amountUsd: 100, currency: 'USD', bankReference: 'IN-' + sessionId };
      if(source==='charters'||source==='catalogOfferings'){
        const first = db.doc('inventoryLocks/'+sessionId+'__2026-12-01');
        await first.set({supplierBlock:true});
        await cashier.call('ledger/confirm-transfer', proof,409);
        assert.equal((await order.get()).get('status'),'pending');
        await first.delete();
      }
      if(source==='charters'||kind==='mobility'){
        const days=source==='charters'?qty:1;
        for(let day=1;day<=days;day++){
          const slot='2026-12-0'+day;
          if(day===days)await cashier.call('ledger/confirm-transfer',proof,409);
          await db.doc('inventoryLocks/'+sessionId+'__'+slot).set({bookingId:referenceId,userId:buyer.uid,slot,resourceId:sessionId});
        }
      }
      await buyer.call('ledger/confirm-transfer', proof, 403);
      assert.equal((await cashier.call('ledger/confirm-transfer', proof)).state, 'escrow');
      await buyer.call('ledger/release', { invoiceId }, 409);
      if (service) {
        const task = { ticketId: referenceId, invoiceId, action: 'accept' };
        await buyer.call('ledger/fulfill', task, 409);
        await supplier.call('ledger/fulfill', task);
        await supplier.call('ledger/fulfill', { ...task, action: 'complete' });
      } else {
        await buyer.call('ledger/complete-stay', { bookingId: referenceId }, 409);
        await supplier.call('ledger/complete-stay', { bookingId: referenceId });
      }
      const completed = await order.get();
      assert.equal(completed.get('status'), 'completed');
      assert.equal(completed.get('fulfilledBy'), payeeId);
      await supplier.call('ledger/release', { invoiceId }, 403);
      assert.equal((await buyer.call('ledger/release', { invoiceId })).payoutUsd, 100 - fee);
      const payout = {
        invoiceId,
        payeeId,
        amountUsd: 100 - fee,
        currency: 'USD',
        reference: 'OUT-' + sessionId,
      };
      await supplier.call('ledger/record-payout', payout, 403);
      await cashier.call('ledger/record-payout', { ...payout, amountUsd: 101 - fee }, 409);
      assert.equal((await cashier.call('ledger/record-payout', payout)).duplicate, false);
      assert.equal((await cashier.call('ledger/record-payout', payout)).duplicate, true);
      const sent = await db.doc('payouts/' + invoiceId).get();
      assert.equal(sent.get('status'), 'sent');
      assert.equal(sent.get('sentBy'), cashier.uid);
      assert.equal(
        (await db.doc('offlineDisbursements/' + sent.get('disbursementId')).get()).get('invoiceId'),
        invoiceId,
      );
      const rows = await cashier.call('ledger/offline-report');
      const results = rows.filter((r: { id: string }) => r.id === invoiceId);
      assert.equal(results.length, 1);
      const row = results[0];
      assert.equal(row.state, 'sent');
      assert.equal(row.amount, 10000);
      assert.equal(row.net, (100 - fee) * 100);
      assert.equal(row.fee, fee * 100);
    });
  }
});

describe('R16 mixed basket receipts', () => {
  const confirm = '/api/ledger/confirm-transfer';
  const adjustment = '/api/ledger/adjust-payout';
  let adminToken: string;
  before(async () => {
    const email = crypto.randomUUID() + '@example.test',
      password = crypto.randomUUID();
    const admin = await getAuth(app).createUser({ email, password, emailVerified: true });
    await db.doc('admins/' + admin.uid).set({ active: true });
    const response = await fetch(
      'http://' + AUTH_HOST + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    );
    assert.equal(response.status, 200);
    adminToken = (await response.json()).idToken;
  });
  async function account(path: string, body: unknown, expected = 200, drop = false) {
    const response = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken },
      body: JSON.stringify(body),
    });
    // The transaction committed, but the caller never receives the application response.
    if (drop) {
      await response.body?.cancel();
      return;
    }
    const text = await response.text();
    assert.equal(response.status, expected, text);
    if (response.ok) return JSON.parse(text);
  }

  async function basket(mixed: boolean) {
    const paymentMethod = 'manager_invoice',
      promoCode = 'BUNDLE5';
    const create = () =>
      post('/api/payments/session', { amountUsd: 200, paymentMethod, promoCode, itemTitle: 'Test bundle' });
    const session = await create();
    assert.equal(session.status, 200, JSON.stringify(session.json));
    const { sessionId, discountUsd, netAmountUsd, appliedPromoCode } = session.json;
    assert.deepEqual([discountUsd, netAmountUsd, appliedPromoCode], [10, 190, promoCode]);
    const batch = db.batch();
    const entries = [true, !mixed].map((service, index) => {
      const id = sessionId + '_' + index;
      const payeeId = 'provider_' + index;
      const listing = db.doc((service ? 'serviceProviders/' : 'stays/') + id);
      const order = db.doc((service ? 'serviceTickets/' : 'bookings/') + 'trip_' + id);
      const invoice = db.doc('invoices/inv_trip_' + id);
      const common = { paymentMethod, promoCode, userId: uid, paymentReference: sessionId, createdAt: new Date() };
      batch.set(listing, {
        id,
        ownerId: payeeId,
        approvalStatus: 'approved',
        priceAmount: 100,
        pricePerMonth: 100,
      });
      batch.set(order, {
        ...common,
        id: order.id,
        status: 'pending',
        ...(service
          ? { dateScheduled: "2026-12-01", providerId: id, providerOwnerId: payeeId, quantity: 1, price: 95 }
          : { stayId: id, stayOwnerId: payeeId, durationMonths: 1, totalAmount: 95 }),
      });
      const platformCommission = service ? 11.40 : 7.60; // 95 × 12% and 95 × 8%
      batch.set(invoice, {
        ...common,
        id: invoice.id,
        status: 'unpaid',
        amount: 95,
        discountAmount: 5,
        referenceId: order.id,
        payeeId,
        platformCommission,
        providerPayout: service ? 83.60 : 87.40,
        appliedCommissionPct: service ? 12 : 8,
        billingType: service ? 'service' : 'rental',
        verticalKey: service ? 'local_service' : 'long_term_rental',
      });
      return { order, invoice, payeeId };
    });
    await batch.commit();
    return {
      entries,
      session: db.doc('paymentSessions/' + sessionId),
      proof: { sessionId, amountUsd: 190, currency: 'USD', cashReceipt: 'R16-' + sessionId },
    };
  }

  it('rejects BUNDLE5 on two services in one category without partial confirmation', async () => {
    const { proof, session, entries } = await basket(false);
    await account(confirm, proof, 409);
    assert.equal((await session.get()).get('status'), 'open');
    for (const { invoice } of entries) assert.equal((await invoice.get()).get('status'), 'unpaid');
    assert.equal((await db.collection('auditLog').where('sessionId', '==', session.id).get()).size, 0);
  });

  it('rejects a mixed basket recorded after quote expiry even with backdated client fields', async () => {
    const { proof, session, entries } = await basket(true);
    const quote = await session.get();
    const start = Number(session.id.split('_')[1]);
    assert.equal(quote.get('expiresAt').toMillis(), start + 900_000);
    await session.update({ expiresAt: new Date(start - 1000) });
    assert.equal((await post('/api/ledger/settle', { sessionId: session.id })).json.message, 'Basket outside quote window');
    for (const entry of entries) await entry.invoice.update({ createdAt: new Date(start - 2000) });
    await account(confirm, proof, 409);
    for (const entry of entries) assert.equal((await entry.invoice.get()).get('status'), 'unpaid');
    assert.equal((await session.get()).get('status'), 'open');
  });

  it('requires review without repricing an unpaid legacy split', async () => {
    const { proof, entries } = await basket(true);
    await entries[0].invoice.update({platformCommission:11,providerPayout:84});
    await account(confirm, proof, 409);
    const old = await entries[0].invoice.get();
    assert.deepEqual([old.get('status'),old.get('platformCommission'),old.get('providerPayout')],['unpaid',11,84]);
    assert.equal((await entries[1].invoice.get()).get('status'),'unpaid');
  });

  it('recovers after an interrupted receipt upload before the transaction', async () => {
    const { proof, session, entries } = await basket(true);
    const payload = JSON.stringify(proof);
    await new Promise<void>((resolve, reject) => {
      const req = request(BASE + confirm, {
        method: 'POST', agent: false,
        headers: { Authorization: 'Bearer ' + adminToken, 'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload) },
      });
      let sent = false;
      req.on('error', error => {
        if (!sent || (error as NodeJS.ErrnoException).code !== 'ECONNRESET') reject(error);
      });
      req.once('close', () => sent ? resolve() : reject(Error('Upload never started')));
      req.write(payload.slice(0, -1), () => { sent = true; req.destroy(); });
    });
    assert.equal((await session.get()).get('status'), 'open');
    for (const entry of entries) assert.equal((await entry.invoice.get()).get('status'), 'unpaid');
    await account(confirm, proof);
    assert.equal((await account(confirm, proof)).duplicate, true);
    assert.equal((await db.collection('auditLog').where('sessionId', '==', session.id).get()).size, 1);
  });

  it('reconciles one discounted receipt after response loss and credits just the selected line once', async () => {
    const { proof, session, entries } = await basket(true);
    const [service, rental] = entries;
    await rental.order.update({ calendarDecision: 'unavailable' });
    await account(confirm, proof, 409);
    assert.equal((await service.invoice.get()).get('status'), 'unpaid');
    await rental.order.update({ calendarDecision: 'available' });
    await account(confirm, proof, 200, true);
    const receipt = (await session.get()).get('confirmationId');
    assert.ok(receipt);
    assert.equal((await account(confirm, proof)).duplicate, true);
    await account(confirm, { ...proof, cashReceipt: 'ANOTHER-' + session.id }, 409);
    const logs = await db.collection('auditLog').where('sessionId', '==', session.id).get();
    assert.equal(logs.size, 1);
    assert.equal(logs.docs[0].get('amount'), 190);
    assert.deepEqual(logs.docs[0].get('invoiceIds').sort(), entries.map((e) => e.invoice.id).sort());
    for (const { invoice, order } of entries) {
      const row = await invoice.get();
      assert.equal(row.get('status'), 'escrow');
      assert.equal(row.get('confirmationId'), receipt);
      assert.equal(
        (
          await db
            .collection('users/' + uid + '/notifications')
            .where('referenceId', '==', order.id)
            .get()
        ).size,
        1,
      );
    }
    const invoiceId = service.invoice.id;
    await service.order.update({
      status: 'completed',
      fulfilledAt: new Date(),
      fulfilledBy: service.payeeId,
      acceptedInvoiceId: invoiceId,
    });
    await account('/api/ledger/release', { invoiceId });
    await account(adjustment, { invoiceId, action: 'hold', version: 0, reason: 'Service adjustment' });
    const credit = {
      invoiceId,
      action: 'partial',
      version: 1,
      reason: 'Shorter service',
      amountUsd: 20,
      feeReductionUsd: 2.4,
      reference: 'CREDIT-' + session.id,
      currency: 'USD',
    };
    await account(adjustment, credit, 200, true);
    assert.equal((await account(adjustment, credit)).duplicate, true);
    await account(adjustment, { ...credit, amountUsd: 21 }, 409);
    assert.equal((await account(confirm, proof)).duplicate, true);
    const adjusted = await service.invoice.get(),
      other = await rental.invoice.get();
    assert.deepEqual(
      [adjusted.get('partialRefundUsd'), adjusted.get('platformCommission'), adjusted.get('providerPayout')],
      [20, 9, 66],
    );
    assert.equal((await db.doc('payouts/' + invoiceId).get()).get('amountUsd'), 66);
    assert.equal((await db.doc('auditLog/partial_' + invoiceId).get()).get('amountUsd'), 20);
    assert.deepEqual(
      [other.get('status'), other.get('amount'), other.get('partialRefundUsd')],
      ['escrow', 95, undefined],
    );
    assert.equal((await db.doc('payouts/' + other.id).get()).exists, false);
    const { financialSummary } = await import('../src/domain/financialSummary');
    const totals = financialSummary(
      [adjusted, other].map((row) => ({
        status: row.get('status'),
        amount: row.get('amount'),
        partialRefundUsd: row.get('partialRefundUsd'),
        platformCommission: row.get('platformCommission'),
        providerPayout: row.get('providerPayout'),
      })),
    );
    assert.deepEqual(
      [totals.paid, totals.escrow, totals.refunded, totals.commission, totals.payable],
      [75, 95, 20, 9, 66],
    );
  });
});
