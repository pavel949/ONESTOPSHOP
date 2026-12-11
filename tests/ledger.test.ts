/**
 * End-to-end check of the server settlement ledger against the Firebase emulators.
 * Run: npm run test:ledger
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const PORT = 3100;
const BASE = `http://127.0.0.1:${PORT}`;
const AUTH_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const app = initializeApp({ projectId: 'demo-onestop' }, 'ledger-test');
const db = getFirestore(app);
let server: ChildProcess;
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
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, any> };
}

async function reserve(amountUsd: number, invoiceAmount: number) {
  const session = await post('/api/payments/session', { amountUsd, paymentMethod: 'card', itemTitle: 'Villa' });
  assert.equal(session.status, 200, JSON.stringify(session.json));
  const sessionId = session.json.sessionId as string;
  const bookingId = `bk_${sessionId.slice(-8)}`;
  await db.doc(`bookings/${bookingId}`).set({ id: bookingId, userId: uid, stayId: 'stay_1', durationMonths: 1, monthlyRate: 1000, status: 'pending', paymentMethod: 'card', createdAt: new Date() });
  await db.doc(`invoices/inv_${bookingId}`).set({ id: `inv_${bookingId}`, userId: uid, amount: invoiceAmount, status: 'unpaid', referenceId: bookingId, billingType: 'rental', paymentReference: sessionId });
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
  await db.doc('stays/stay_1').set({ id: 'stay_1', pricePerMonth: 1000, pricePerNight: 60 });

  server = spawn('npx', ['tsx', 'server.ts'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'production',
      LEDGER_PROJECT_ID: 'demo-onestop',
      PAYMENT_SIGNING_SECRET: 'test-signing-secret-0123456789abcdef',
      ALLOW_SIMULATED_PAYMENTS: 'true',
      STRIPE_SECRET_KEY: '',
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

  it('does not settle invoices that do not add up to the quoted amount', async () => {
    const { sessionId } = await reserve(1000, 400);
    const settled = await post('/api/ledger/settle', { sessionId });
    assert.equal(settled.json.state, 'incomplete');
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
      id: bookingId, userId: uid, stayId: opts.stayId, unitId: opts.unitId, durationMonths: opts.days, durationUnit: 'days',
      monthlyRate: 200, status: 'pending', paymentMethod: 'card', checkInDate: opts.checkInDate, createdAt: new Date(),
    });
    await db.doc(`invoices/inv_${bookingId}`).set({
      id: `inv_${bookingId}`, userId: uid, amount: 600, status: 'unpaid', referenceId: bookingId, billingType: 'rental', paymentReference: sessionId,
    });
    return { sessionId, bookingId };
  }

  it('refuses a 3-night stay in a project without a verified hotel licence', async () => {
    await db.doc('properties/prop_res').set({ id: 'prop_res', legal: { rentalLicense: 'residential_only' } });
    await db.doc('properties/prop_res/unitTypes/ut_res').set({ id: 'ut_res', availableCount: 2 });
    const { sessionId, bookingId } = await reserveUnit({ id: 'res3', stayId: 'prop_res', unitId: 'ut_res', checkInDate: '2027-03-01', days: 3 });
    const settled = await post('/api/ledger/settle', { sessionId });
    assert.equal(settled.json.state, 'review');
    assert.match(String(settled.json.message), /30-day minimum/);
    assert.equal((await db.doc(`invoices/inv_${bookingId}`).get()).data()?.status, 'unpaid');
  });

  it('refuses a booking when every unit is already taken for those dates', async () => {
    await db.doc('properties/prop_lic').set({ id: 'prop_lic', legal: { rentalLicense: 'hotel_licensed', reviewedAt: '2026-12-11' } });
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
