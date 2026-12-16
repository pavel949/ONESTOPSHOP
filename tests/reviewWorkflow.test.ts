import {createServer} from 'node:net';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { reconcileStripeReview } from '../server/stripeReview';

const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
for (const host of [authHost, process.env.FIRESTORE_EMULATOR_HOST]) {
  assert.match(host ?? '', /^(localhost|127\.0\.0\.1):\d+$/, 'Local emulators required');
}
const projectId = 'demo-onestop';
const app = initializeApp({ projectId }, 'workflow-test');
const db = getFirestore(app);
let url:string;
const key = () => randomUUID().replaceAll('-', '');
const actors: { uid: string; token: string }[] = [];
let server: ChildProcess;

before(async () => {
  for (const role of ['customer', 'admin', 'admin', 'inactive']) {
    const email = key() + '@example.test';
    const password = randomUUID();
    const { uid } = await getAuth(app).createUser({ email, password, emailVerified: true });
    const signIn = await fetch('http://' + authHost + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=test', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(signIn.status, 200);
    actors.push({ uid, token: (await signIn.json()).idToken });
    if (role !== 'customer') await db.doc('admins/' + uid).create({ active: role === 'admin' });
  }
  // Never probe the preview server used by a concurrent browser suite.
  const probe=createServer()
  await new Promise<void>((resolve,reject)=>probe.once('error',reject).listen(0,'127.0.0.1',resolve))
  const address=probe.address()
  assert(address&&typeof address!=='string')
  const port=address.port
  await new Promise<void>(resolve=>probe.close(()=>resolve()))
  const base='http://127.0.0.1:'+port
  url=base+'/api/ledger/stripe-reviews'
  server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env: {
      ...process.env, PORT: String(port), NODE_ENV: 'production', LEDGER_PROJECT_ID: projectId,
      PAYMENT_SIGNING_SECRET: randomUUID(), STRIPE_SECRET_KEY: '', STRIPE_WEBHOOK_SECRET: '',
      ALLOW_SIMULATED_PAYMENTS: 'false', ADMIN_EMAILS: '',
    },
    stdio: 'inherit',
  });
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) break;
    if (await fetch(base + '/readyz').then(r => r.ok).catch(() => false)) return;
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  throw new Error('Local test server did not start');
});

after(async () => {
  server?.kill();
  await deleteApp(app);
});

function post(actor: number, body: object) {
  const token = actors[actor]?.token;
  return fetch(url + '/action', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body),
  });
}

async function dispute(linked = false) {
  const intent = 'pi_' + key();
  const id = 'evt_' + key();
  const session = db.doc('paymentSessions/chk_' + key());
  const invoice = db.collection('invoices').doc();
  const payout = db.doc('payouts/' + invoice.id);
  const receipt = db.doc('stripeReceipts/' + intent);
  if (linked) {
    const uid = actors[0].uid;
    const batch = db.batch();
    batch.create(receipt, { sessionId: session.id, invoiceIds: [invoice.id], amountCents: 500, currency: 'usd' });
    batch.create(session, { uid, stripePaymentIntent: intent, paidVia: 'stripe', status: 'paid', netAmountUsd: 5 });
    batch.create(invoice, { userId: uid, amount: 5, settledVia: 'stripe', status: 'paid', paymentReference: session.id });
    batch.create(payout, { status: 'queued', amountUsd: 4 });
    await batch.commit();
  }
  const result = await reconcileStripeReview(db, {
    id, type: 'charge.dispute.created',
    data: { object: { id: 'dp_' + key(), payment_intent: intent, amount: 500, currency: 'usd' } },
  });
  assert.equal(result, linked ? 'held_for_review' : 'unmatched');
  return { id, review: db.doc('stripeReviews/' + id), payout,
    finance: [receipt, session, invoice, payout, db.doc('stripeReviewIntents/' + intent)] };
}

const claim = (id: string) => ({ id, action: 'claim' });
const documentCase = (id: string, reference = 'CASE-' + key()) => ({
  id, action: 'document', outcome: 'reconciled', reference,
});

test('requires an active administrator, valid case and strict allowlist of commands', async () => {
  const { id, review } = await dispute();
  assert.equal((await post(-1, claim(id))).status, 401);
  assert.equal((await post(0, claim(id))).status, 403);
  assert.equal((await post(3, claim(id))).status, 403);
  const disabled = await fetch(url,{headers:{ Authorization:'Bearer '+actors[3].token }});
  assert.equal(disabled.status,403);
  assert.equal((await post(1, claim('evt_' + key()))).status, 404);
  assert.equal((await post(1, documentCase(id))).status, 409);
  for (const body of [
    claim('invalid'), { ...claim(id), claimedBy: actors[2].uid }, { ...claim(id), action: 'release' },
    { ...documentCase(id), outcome: 'refunded' }, documentCase(id, '123'), documentCase(id, 'ref with spaces'),
    documentCase(id, 'A'.repeat(101)), { ...documentCase(id), reviewRequired: false },
  ]) assert.equal((await post(1, body)).status, 400);
  assert.equal((await review.get()).get('workflow'), undefined);
});

test('concurrent assignment has one winner, retries are safe and another operator cannot take over', async () => {
  const { id, review } = await dispute();
  const results = await Promise.all([post(1, claim(id)), post(2, claim(id))]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const winner = results[0].ok ? 1 : 2;
  const retry = await post(winner, claim(id));
  assert.deepEqual(await retry.json(), { id, workflow: 'claimed', duplicate: true });
  assert.equal((await post(3 - winner, documentCase(id))).status, 409);
  assert.equal((await review.get()).get('claimedBy'), actors[winner].uid);
  assert.equal((await review.get()).get('status'), 'unmatched');
});

test('documentation is immutable, audited and visible to the operator without releasing any financial hold', async () => {
  const { id, review, finance, payout } = await dispute(true);
  const before = await db.getAll(...finance);
  assert.equal((await payout.get()).get('status'), 'held');
  assert.equal((await post(1, claim(id))).status, 200);
  const command = documentCase(id);
  const results = await Promise.all([post(1, command), post(1, command)]);
  assert.deepEqual(results.map(r => r.status), [200, 200]);
  assert.deepEqual((await Promise.all(results.map(r => r.json()))).map(r => r.duplicate).sort(), [false, true]);
  assert.equal((await post(1, { ...command, outcome: 'escalated' })).status, 409);
  assert.equal((await post(1, documentCase(id))).status, 409);
  const row = await review.get();
  assert.equal(row.get('workflow'), 'documented');
  assert.equal(row.get('status'), 'open');
  assert.equal(row.get('documentedBy'), actors[1].uid);
  assert.equal(row.get('reference'), command.reference);
  for (const action of ['claim', 'document']) {
    const audit = await db.doc('auditLog/stripe_review_' + action + '_' + id).get();
    assert.equal(audit.get('by'), actors[1].uid);
    assert.equal(audit.get('financialExecution'), false);
    assert.ok(audit.get('at').toMillis());
  }
  for (const actor of [1, 2]) {
    const response = await fetch(url, { headers: { Authorization: 'Bearer ' + actors[actor].token } });
    assert.equal(response.status, 200);
    const item = (await response.json()).items.find((r: { id: string }) => r.id === id);
    assert.equal(item.workflow, 'documented');
    assert.equal(item.mine, actor === 1);
    assert.equal(item.outcome, command.outcome);
    assert.equal(item.reference, command.reference);
    assert.ok(Date.parse(item.documentedAt) >= Date.parse(item.claimedAt));
  }
  const after = await db.getAll(...finance);
  for (let i = 0; i < before.length; i++) assert.ok(before[i].updateTime!.isEqual(after[i].updateTime!));
});

test('a case-insensitive evidence reference can be reserved by only one review', async () => {
  const a = await dispute();
  const b = await dispute();
  assert.equal((await post(1, claim(a.id))).status, 200);
  assert.equal((await post(2, claim(b.id))).status, 200);
  const reference = 'Report/' + key();
  const results = await Promise.all([
    post(1, { ...documentCase(a.id, reference), outcome: 'escalated' }),
    post(2, { ...documentCase(b.id, reference.toUpperCase()), outcome: 'correction_required' }),
  ]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const cases = await db.getAll(a.review, b.review);
  assert.deepEqual(cases.map(c => c.get('workflow')).sort(), ['claimed', 'documented']);
});
