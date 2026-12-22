import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc } from 'firebase/firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL, initLedger, ledgerDb } from '../server/ledger';
import { bootstrapOwner } from '../server/adminBootstrap';

test('only the verified owner email gets an admin record, once, and a switched-off record stays off', async () => {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '';
  assert.match(host, /^(127\.0\.0\.1|localhost):\d+$/);
  const projectId = process.env.LEDGER_PROJECT_ID = 'demo-onestop';
  const env = await initializeTestEnvironment({ projectId, firestore: {
    host: host.split(':')[0], port: Number(host.split(':')[1]), rules: readFileSync('firestore.rules', 'utf8'),
  } });
  assert.ok(initLedger());
  const db = ledgerDb()!;
  try {
    const stamp = Date.now();
    const owner = 'owner_' + stamp, stranger = 'stranger_' + stamp, off = 'off_' + stamp;
    assert.equal(await bootstrapOwner(null), 403);
    assert.equal(await bootstrapOwner({ uid: stranger, email: 'someone@example.test' }), 403);
    assert.equal((await db.doc('admins/' + stranger).get()).exists, false);

    assert.equal(await bootstrapOwner({ uid: owner, email: BOOTSTRAPPED_ADMIN_EMAIL.toUpperCase() }), 201);
    const record = (await db.doc('admins/' + owner).get()).data()!;
    assert.equal(record.uid, owner);
    assert.equal(record.email, BOOTSTRAPPED_ADMIN_EMAIL);
    assert.equal(record.active, true);
    assert.equal(await bootstrapOwner({ uid: owner, email: BOOTSTRAPPED_ADMIN_EMAIL }), 200);

    // The rules now treat the owner as an administrator; a stranger still cannot read admin records.
    const as = (uid: string, email: string) => env.authenticatedContext(uid, { email_verified: true, email }).firestore();
    await assertSucceeds(getDoc(doc(as(owner, BOOTSTRAPPED_ADMIN_EMAIL), 'admins', stranger)));
    await assertFails(getDoc(doc(as(stranger, 'someone@example.test'), 'admins', owner)));

    await db.doc('admins/' + off).set({ uid: off, email: BOOTSTRAPPED_ADMIN_EMAIL, createdAt: new Date(), active: false });
    assert.equal(await bootstrapOwner({ uid: off, email: BOOTSTRAPPED_ADMIN_EMAIL }), 409);
    assert.equal((await db.doc('admins/' + off).get()).get('active'), false);
  } finally {
    await env.cleanup();
  }
});
