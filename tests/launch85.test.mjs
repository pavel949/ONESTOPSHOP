import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { plan } from '../scripts/launch85.mjs';
const settings = {
  NODE_ENV: 'production',
  APP_URL: 'https://site.example.org',
  PAYMENT_SIGNING_SECRET: randomUUID(),
  GOOGLE_APPLICATION_CREDENTIALS: '/mounted/account.json',
};
test('manager invoice requires neither Stripe nor a bank transfer', () => {
  const { checks, wire, card } = plan(settings, 'demo');
  assert.equal(wire || card, false);
  assert.ok(Object.values(checks).every(Boolean));
});
test('blocks mixed destinations, partial configuration, unsafe client exposure and development modes', () => {
  for (const bad of [
    { VITE_BUNDLE: settings.PAYMENT_SIGNING_SECRET },
    { LEDGER_PROJECT_ID: 'other' },
    { APP_URL: 'http://localhost' },
    { APP_URL: 'https://127.0.0.1' },
    { FIRESTORE_EMULATOR_HOST: 'false' },
    { BANK_WIRE_BANK_NAME: 'bank' },
    { STRIPE_SECRET_KEY: 'partial' },
    { FIREBASE_SERVICE_ACCOUNT_JSON: '{}' },
    { DIRECT_REQUEST_HOLD_MINUTES: '-1' },
    { ALLOW_SIMULATED_PAYMENTS: 'true' },
    { PAYMENT_SIGNING_SECRET: 'a'.repeat(35) },
  ]) {
    const r = plan({ ...settings, ...bad }, 'demo');
    assert.ok(Object.values(r.checks).includes(false));
    assert.ok(!JSON.stringify(r).includes(settings.PAYMENT_SIGNING_SECRET));
  }
});
test('Cloud Run accepts managed identity without a JSON key, local hosts do not', () => {
  const cloud = {...settings, GOOGLE_APPLICATION_CREDENTIALS:'', K_SERVICE:'oss', K_REVISION:'oss-001'};
  assert.equal(plan(cloud,'demo').checks.credentials,true);
  assert.equal(plan({...cloud,K_REVISION:''},'demo').checks.credentials,false);
});
