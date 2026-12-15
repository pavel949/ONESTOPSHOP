import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOTSTRAPPED_ADMIN_EMAIL, isOwnerEmail, ownerEmail } from '../server/ledger';

test('owner email defaults to the bootstrap address and can be replaced by OWNER_EMAIL', () => {
  const prev = process.env.OWNER_EMAIL;
  try {
    delete process.env.OWNER_EMAIL;
    assert.equal(ownerEmail(), BOOTSTRAPPED_ADMIN_EMAIL);
    assert.equal(isOwnerEmail(BOOTSTRAPPED_ADMIN_EMAIL), true);

    process.env.OWNER_EMAIL = '  owner@example.test ';
    assert.equal(ownerEmail(), 'owner@example.test');
    assert.equal(isOwnerEmail('owner@example.test'), true);
    assert.equal(isOwnerEmail(BOOTSTRAPPED_ADMIN_EMAIL), false, 'the bootstrap address stops being owner once OWNER_EMAIL is set');

    process.env.OWNER_EMAIL = '   ';
    assert.equal(ownerEmail(), BOOTSTRAPPED_ADMIN_EMAIL, 'blank value falls back, never leaves the gate open');
  } finally {
    if (prev === undefined) delete process.env.OWNER_EMAIL; else process.env.OWNER_EMAIL = prev;
  }
});

test('missing or different emails are never the owner', () => {
  delete process.env.OWNER_EMAIL;
  assert.equal(isOwnerEmail(undefined), false);
  assert.equal(isOwnerEmail(null), false);
  assert.equal(isOwnerEmail(''), false);
  assert.equal(isOwnerEmail('someone@else.test'), false);
});
