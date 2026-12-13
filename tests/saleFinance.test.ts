import { it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { initLedger, ledgerDb } from '../server/ledger';
import { registerSaleFinance } from '../server/saleFinance';
import { saleCommissionUsd } from '../src/domain/saleFinance';

it('commission is rounded half up in cents', () => {
  assert.equal(saleCommissionUsd(100.5, 100), 1.01);
  for (const bps of [0, -1, 1.5, 10001]) assert.equal(saleCommissionUsd(100, bps), 0);
  assert.equal(saleCommissionUsd(1.001, 5000), 0);
});

it('emulated sale receipt, replay, conflicts, reversal and evidence review', async (t) => {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST!;
  for (const h of [host, process.env.FIRESTORE_EMULATOR_HOST]) assert.match(h!, /^127\.0\.0\.1:\d+$/);
  process.env.LEDGER_PROJECT_ID = 'demo-sale-finance';
  assert.ok(initLedger());
  const db = ledgerDb()!;
  const app = express();
  app.use(express.json());
  registerSaleFinance(app);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await deleteApp(getApp('ledger'));
  });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const email = crypto.randomUUID() + '@example.test',
    password = crypto.randomUUID();
  const user = await getAuth(getApp('ledger')).createUser({ email, password, emailVerified: true });
  const { idToken } = await (
    await fetch(
      'http://' + host + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    )
  ).json();
  const call = (body?: object) =>
    fetch('http://127.0.0.1:' + address.port + '/api/admin/sale-finance', {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + idToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  const receive = {
    action: 'receive',
    dealId: 'a',
    reference: 'ABC 1234',
    agreedPriceUsd: 100.5,
    rateBps: 100,
    commissionUsd: 1.01,
  };
  assert.equal((await call()).status, 403);
  assert.equal((await call(receive)).status, 403);
  await db.doc('admins/' + user.uid).set({ active: true });
  await db.doc('properties/home').set({ ownerId: 'owner', destinationId: 'phuket' });
  for (const id of ['a', 'b'])
    await db
      .doc('deals/' + id)
      .set({
        id,
        projectId: 'home',
        ownerId: 'owner',
        userId: 'buyer',
        destinationId: 'phuket',
        projectTitle: 'Villa',
        dealMode: 'buy_new',
        stage: 'handover',
        agreedPriceUsd: 100.5,
      });
  assert.equal((await call(receive)).status, 409);
  for (const id of ['a', 'b']) await db.doc('deals/' + id).update({ stage: 'closed' });
  assert.equal((await call({ ...receive, agreedPriceUsd: 101 })).status, 409);
  assert.equal((await call({ ...receive, commissionUsd: 2 })).status, 400);
  assert.deepEqual(
    (await Promise.all([call(receive), call(receive)])).map((r) => r.status),
    [200, 200],
  );
  assert.equal((await call({ ...receive, dealId: 'b', reference: 'abc1234' })).status, 409);
  assert.equal((await call({ ...receive, reference: 'ABC 5678' })).status, 409);
  assert.equal((await (await call()).json()).netUsd, 1.01);
  const reverse = { action: 'reverse', dealId: 'a', reason: 'Corrected statement', reference: 'REF 001' };
  assert.equal((await call(reverse)).status, 200);
  assert.equal((await call(reverse)).status, 200);
  assert.equal((await call(receive)).status, 409);
  const summary = await (await call()).json();
  assert.deepEqual(
    [summary.receivedUsd, summary.reversedUsd, summary.netUsd, summary.reviewCount],
    [1.01, 1.01, 0, 0],
  );
  await db.doc('saleCommissions/a').update({ commissionUsd: 99 });
  const review = await (await call()).json();
  assert.deepEqual([review.receivedUsd, review.reviewCount], [0, 1]);
});
