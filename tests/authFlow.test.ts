import test from 'node:test';
import assert from 'node:assert/strict';
import type { User } from 'firebase/auth';
import {
  describeAuthError,
  describeSignInError,
  extractAuthErrorCode,
  isPopupDismissed,
  validateAuthEmail,
  validatePasswordStrength,
  type AuthActionContext,
} from '../src/domain/authMessages';
import { inspectUserProviders } from '../src/services/authClient';

const CODES = [
  'auth/popup-blocked',
  'auth/network-request-failed',
  'auth/invalid-credential',
  'auth/wrong-password',
  'auth/user-not-found',
  'auth/invalid-login-credentials',
  'auth/email-already-in-use',
  'auth/weak-password',
  'auth/invalid-email',
  'auth/missing-email',
  'auth/missing-password',
  'auth/too-many-requests',
  'auth/user-disabled',
  'auth/account-exists-with-different-credential',
  'auth/credential-already-in-use',
  'auth/provider-already-linked',
  'auth/requires-recent-login',
  'auth/operation-not-allowed',
  'auth/unauthorized-domain',
  'auth/internal-error',
  'auth/invalid-api-key',
  'auth/configuration-not-found',
  'unknown-code',
  '',
];

const CONTEXTS: AuthActionContext[] = [
  'google',
  'email-signin',
  'email-signup',
  'reset',
  'verify',
  'link-google',
  'link-password',
];

test('describeAuthError returns calm human copy with no SDK leaks or RU exclamation marks', () => {
  for (const ctx of CONTEXTS) {
    for (const code of CODES) {
      const ru = describeAuthError(code, true, ctx);
      const en = describeAuthError(code, false, ctx);
      assert.ok(ru.message.length > 20, `RU message too short for ${ctx}/${code}: ${ru.message}`);
      assert.ok(en.message.length > 20, `EN message too short for ${ctx}/${code}: ${en.message}`);
      assert.doesNotMatch(ru.message, /firebase|auth\//i);
      assert.doesNotMatch(en.message, /firebase|auth\//i);
      assert.doesNotMatch(ru.message, /!/);
    }
  }
});

test('describeAuthError distinguishes operation-not-allowed between Google and Email/Password', () => {
  const googleMsg = describeAuthError('auth/operation-not-allowed', false, 'google').message;
  const emailMsg = describeAuthError('auth/operation-not-allowed', false, 'email-signin').message;
  assert.match(googleMsg, /Google sign-in is unavailable/);
  assert.match(emailMsg, /Email and password sign-in is not enabled yet/);
  assert.equal(describeSignInError('auth/operation-not-allowed', false).message, googleMsg);
});

test('validateAuthEmail and validatePasswordStrength enforce clean client validation', () => {
  assert.ok(validateAuthEmail('', true));
  assert.ok(validateAuthEmail('not-an-email', false));
  assert.equal(validateAuthEmail('guest@myuno.space', true), null);
  assert.equal(validateAuthEmail('  guest@myuno.space ', false), null);

  assert.ok(validatePasswordStrength('', true));
  assert.ok(validatePasswordStrength('short7', false));
  assert.equal(validatePasswordStrength('StrongPass88', true), null);
  assert.equal(validatePasswordStrength('a'.repeat(129), false) !== null, true);
});

test('extractAuthErrorCode and isPopupDismissed classify popup cancellations cleanly', () => {
  assert.equal(extractAuthErrorCode({ code: 'auth/popup-closed-by-user' }), 'auth/popup-closed-by-user');
  assert.equal(extractAuthErrorCode(new Error('plain')), '');
  assert.equal(extractAuthErrorCode(null), '');
  assert.equal(isPopupDismissed('auth/popup-closed-by-user'), true);
  assert.equal(isPopupDismissed('auth/cancelled-popup-request'), true);
  assert.equal(isPopupDismissed('auth/popup-blocked'), false);
});

test('inspectUserProviders summarizes Google and Password links accurately', () => {
  const empty = inspectUserProviders(null);
  assert.deepEqual(empty, {
    email: '',
    emailVerified: false,
    hasGoogle: false,
    hasPassword: false,
    providers: [],
  });

  const dualUser = {
    email: 'traveler@myuno.space',
    emailVerified: true,
    providerData: [
      { providerId: 'google.com', email: 'traveler@myuno.space' },
      { providerId: 'password', email: 'traveler@myuno.space' },
    ],
  } as unknown as User;

  const summary = inspectUserProviders(dualUser);
  assert.equal(summary.email, 'traveler@myuno.space');
  assert.equal(summary.emailVerified, true);
  assert.equal(summary.hasGoogle, true);
  assert.equal(summary.hasPassword, true);
  assert.deepEqual(summary.providers, ['google.com', 'password']);
});
