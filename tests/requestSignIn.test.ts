import test from 'node:test';
import assert from 'node:assert/strict';
import { requestSession, syncRequestSession } from '../src/domain/requestSignIn';

test('only the open form that asked for authentication can resume', () => {
  const guest = requestSession(null);
  const attempt = { ...guest, phase: 'signing-in' } as const;
  assert.deepEqual(syncRequestSession(attempt, 'one', true), {
    member:'one', generation:0, phase:'review',
  });
  assert.equal(syncRequestSession(guest, 'one', true).generation, 1);
  const closed = syncRequestSession(attempt, null, false);
  assert.equal(closed.phase, 'draft');
  assert.equal(syncRequestSession(closed, 'one', true).generation, 1);
});

test('profile refresh is stable while logout and direct account switch reset drafts', () => {
  const signed = requestSession('one');
  assert.equal(syncRequestSession(signed, 'one', true), signed);
  const other = syncRequestSession(signed, 'two', true);
  assert.equal(other.generation, 1);
  assert.equal(other.phase, 'draft');
  const signedOut = syncRequestSession(other, null, true);
  assert.deepEqual(signedOut, { member:null, generation:2, phase:'draft' });
});
