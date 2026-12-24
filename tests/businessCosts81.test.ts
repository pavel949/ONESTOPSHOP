import { it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { BOOTSTRAPPED_ADMIN_EMAIL, initLedger, ledgerDb } from '../server/ledger';
import {
  registerBusinessCosts,
  usdCents,
  businessCosts,
} from '../server/businessCosts';
it('parses only exact USD strings', () => {
  assert.equal(usdCents('15.21'), 1521);
  assert.equal(usdCents('0.01'), 1);
  for (const v of [12, 0, '12.123', '1e3', '-17', '0', '8.'])
    assert.equal(usdCents(v), 0);
});
it('authenticated journal, duplicate bills, approval, settlement, cancellation, invariant checks', async (t) => {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST!;
  for (const h of [host, process.env.FIRESTORE_EMULATOR_HOST])
    assert.match(h!, /^127\.0\.0\.1:\d+$/);
  process.env.LEDGER_PROJECT_ID = 'demo-onestop';
  assert.ok(initLedger());
  const db = ledgerDb()!,
    app = express();
  app.use(express.json());
  registerBusinessCosts(app);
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
  const user = await getAuth(getApp('ledger')).createUser({
    email,
    password,
    emailVerified: true,
  });
  const { idToken } = await (
    await fetch(
      'http://' +
        host +
        '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      },
    )
  ).json();
  const secondEmail = crypto.randomUUID() + '@example.test';
  const second = await getAuth(getApp('ledger')).createUser({
    email: secondEmail,
    password,
    emailVerified: true,
  });
  const auth2 = await (
    await fetch(
      'http://' +
        host +
        '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: secondEmail,
          password,
          returnSecureToken: true,
        }),
      },
    )
  ).json();
  await db.doc('admins/' + second.uid).set({ active: true });
  const call = (
    b?: { action?: string; [k: string]: unknown },
    token = b?.action === 'approve' ? auth2.idToken : idToken,
  ) =>
    fetch(
      'http://127.0.0.1:' +
        address.port +
        '/api/admin/business-costs?destination=phuket',
      {
        method: b ? 'POST' : 'GET',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(b),
      },
    );
  const draft = {
    destinationId: 'phuket',
    action: 'submit',
    date: '2025-12-14',
    amountUsd: '123.45',
    receipt: 'Cleaning-77',
    category: 'cleaning',
    source: 'properties',
    refId: 'apartment81',
    memo: 'Clean after departure',
  };
  assert.equal((await call()).status, 403);
  assert.equal((await call(draft)).status, 403);
  await db.doc('admins/' + user.uid).set({ active: true });
  await db.doc('properties/apartment81').set({ destinationId: 'phuket' });
  for (const date of ['2025-02-29', '2099-01-01', '2024-2-1'])
    assert.equal((await call({ ...draft, date })).status, 400);
  assert.equal((await call({ ...draft, destinationId: 'other' })).status, 409);
  const submissions = await Promise.all([
    call(draft),
    call({ ...draft, receipt: 'clean ing-77' }),
  ]);
  assert.deepEqual(submissions.map((r) => r.status).sort(), [200, 409]);
  const { id } = await submissions.find((r) => r.ok)!.json();
  const a = { destinationId: 'phuket', id, version: 1, action: 'approve' };
  const payment = {
    ...a,
    action: 'pay',
    paidDate: draft.date,
    amountUsd: draft.amountUsd,
    paymentRef: 'Ref 00081',
  };
  assert.equal((await call(payment)).status, 409);
  assert.equal((await call(a, idToken)).status, 403);
  assert.equal((await call(a)).status, 200);
  assert.equal((await call(a)).status, 409);
  payment.version = 2;
  assert.equal((await call(payment, auth2.idToken)).status, 403);
  assert.equal((await call({ ...payment, amountUsd: '123.46' })).status, 400);
  assert.equal(
    (await call({ ...payment, paidDate: '2025-01-01' })).status,
    400,
  );
  assert.deepEqual(
    (await Promise.all([call(payment), call(payment)]))
      .map((r) => r.status)
      .sort(),
    [200, 409],
  );
  assert.equal(
    (await call({ ...a, version: 3, action: 'void', reason: 'test' })).status,
    409,
  );
  // The platform owner runs an expense alone. An employee above could not.
  const people = getAuth(getApp('ledger'));
  const known = await people.getUserByEmail(BOOTSTRAPPED_ADMIN_EMAIL).catch(() => null);
  const boss = known ?? (await people.createUser({ email: BOOTSTRAPPED_ADMIN_EMAIL, password, emailVerified: true }));
  if (known) await people.updateUser(boss.uid, { password, emailVerified: true });
  const bossToken = (await (await fetch('http://' + host + '/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: BOOTSTRAPPED_ADMIN_EMAIL, password, returnSecureToken: true }),
  })).json()).idToken;
  const own = await (await call({ ...draft, receipt: 'Owner-1' }, bossToken)).json();
  assert.equal((await call({ ...a, id: own.id }, bossToken)).status, 200);
  assert.equal((await call({ ...payment, id: own.id, paymentRef: 'Own 00001' }, bossToken)).status, 200);
  const trail = await db.doc('businessCosts/' + own.id).get();
  assert.deepEqual([trail.get('submittedBy'), trail.get('approvedBy'), trail.get('paidBy')], [boss.uid, boss.uid, boss.uid]);
  await db.recursiveDelete(trail.ref);
  if (!known) await people.deleteUser(boss.uid);
  const row2 = await (await call({ ...draft, receipt: 'Cleaning-88' })).json();
  assert.equal((await call({ ...a, id: row2.id })).status, 200);
  assert.equal(
    (await call({ ...payment, id: row2.id, paymentRef: 'ref00081' })).status,
    409,
  );
  assert.equal(
    (
      await call({
        ...a,
        id: row2.id,
        action: 'void',
        reason: 'incorrect',
        version: 2,
      })
    ).status,
    200,
  );
  const costs = await businessCosts(db, 'phuket');
  assert.equal(costs.find((c) => c.state === 'paid')?.amountCents, 12345);
  assert.equal(costs.find((c) => c.state === 'void')?.id, row2.id);
  assert.equal(
    (await db.collection('businessCosts/' + id + '/events').get()).size,
    3,
  );
  assert.equal((await call()).status, 200);
  await db.doc('destinations/phuket').set({ active: true }, { merge: true });
  for (const key of ['a', 'b'])
    await db
      .doc('businessContracts/' + key)
      .set({
        assetSource: 'stays',
        revision: 1,
        start: '2025-01-01',
        end: '2025-12-31',
        destinationId: 'phuket',
        state: 'active',
      });
  const splitBill = {
    ...draft,
    receipt: 'split-87',
    source: 'general',
    refId: '',
    allocations: [
      { contractId: 'a', revision: 1, usd: '23.45' },
      { contractId: 'b', revision: 1, usd: '100' },
    ],
  };
  for (const diff of [{ contractId: 'a' }, { revision: 2 }, { usd: '99.99' }])
    assert.equal(
      (
        await call({
          ...splitBill,
          allocations: [
            splitBill.allocations[0],
            { ...splitBill.allocations[1], ...diff },
          ],
        })
      ).status,
      409,
    );
  const saved = await call(splitBill);
  assert.equal(saved.status, 200);
  const bill = await saved.json();
  assert.deepEqual(
    bill.allocations.map((x: { amountCents: number }) => x.amountCents),
    [2345, 10000],
  );
  await db.doc('businessContracts/b').update({ revision: 2 });
  assert.equal(
    (
      await call({
        action: 'approve',
        id: bill.id,
        version: 1,
        destinationId: 'phuket',
      })
    ).status,
    409,
  );
  await db.doc('businessCosts/' + id).update({ amountCents: 1 });
  assert.equal((await call()).status, 409);
  await db.doc('admins/' + user.uid).update({ active: false });
  assert.equal((await call()).status, 403);
});
