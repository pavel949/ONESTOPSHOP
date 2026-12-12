import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it, after } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/checkStripe.mjs', import.meta.url));
const cwd = mkdtempSync(join(tmpdir(), 'stripe-offline-'));
after(() => rmSync(cwd, { recursive: true, force: true }));
const marker = () => randomBytes(16).toString('hex');
const synthetic = {
  NODE_ENV: 'production',
  LEDGER_PROJECT_ID: 'demo-onestop',
  APP_URL: 'https://pay.' + marker() + '.com',
  FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
    type: 'service_account',
    project_id: 'demo-onestop',
    client_email: 'synthetic@example.test',
    private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({
      format: 'pem',
      type: 'pkcs8',
    }),
  }),
  STRIPE_SECRET_KEY: 'sk_live_' + marker(),
  STRIPE_WEBHOOK_SECRET: 'whsec_' + marker(),
  PAYMENT_SIGNING_SECRET: marker(),
};
const testKey = 'sk_test_' + marker();
function probe(overrides = {}, args = [], status = 1, dir = cwd) {
  const env = { ...synthetic, ...overrides };
  const result = spawnSync(process.execPath, [script, ...args], {
    env,
    cwd: dir,
    encoding: 'utf8',
    timeout: 5000,
  });
  const output = result.stdout + result.stderr;
  for (const value of [
    synthetic.APP_URL,
    synthetic.STRIPE_SECRET_KEY,
    synthetic.STRIPE_WEBHOOK_SECRET,
    synthetic.PAYMENT_SIGNING_SECRET,
    testKey,
    'BEGIN PRIVATE KEY',
    'synthetic@example.test',
    ...args.filter((s) => s !== '--test'),
  ]) {
    assert.ok(!output.includes(value), 'unexpected disclosure');
  }
  assert.equal(result.status, status);
  if (status === 0) assert.match(output, /NOT TESTED Stripe account/);
  return output;
}

it('requires the intended mode, a separate webhook key and an independent signing secret', () => {
  probe({}, [], 0);
  probe({ STRIPE_SECRET_KEY: testKey }, ['--test'], 0);
  probe({ STRIPE_SECRET_KEY: testKey });
  probe({}, ['--test']);
  probe(
    {
      STRIPE_SECRET_KEY: 'sk_live_' + marker().slice(0, 16),
      STRIPE_WEBHOOK_SECRET: 'whsec_' + marker().slice(0, 16),
    },
    [],
    0,
  );
  for (const fields of [
    { STRIPE_SECRET_KEY: 'sk_live_' + marker().slice(0, 15) },
    { STRIPE_SECRET_KEY: '' },
    { STRIPE_WEBHOOK_SECRET: 'whsec_' + marker().slice(0, 15) },
    { STRIPE_WEBHOOK_SECRET: '' },
    { PAYMENT_SIGNING_SECRET: synthetic.STRIPE_WEBHOOK_SECRET },
    { PAYMENT_SIGNING_SECRET: marker().slice(1) },
  ])
    probe(fields);
});

it('rejects non-public redirect targets, insecure transport and credentials in URLs', () => {
  for (const APP_URL of [
    '',
    'https://localhost',
    'https://127.0.0.1',
    'https://[::1]',
    'https://example.com',
    'http://checkout.invalid',
    synthetic.APP_URL + '/order',
    synthetic.APP_URL + '?v=1',
    synthetic.APP_URL + '#section',
    'https://user:' + testKey + '@checkout.invalid',
  ])
    probe({ APP_URL });
});

it('checks deployment settings, project and public variables without exposing values', () => {
  for (const fields of [
    { NODE_ENV: 'development' },
    { ALLOW_SIMULATED_PAYMENTS: 'true' },
    { FIRESTORE_EMULATOR_HOST: 'localhost:8686' },
    { FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9696' },
    { LEDGER_PROJECT_ID: 'other' },
    { FIREBASE_SERVICE_ACCOUNT_JSON: '{}' },
    { VITE_WRONG_KEY: synthetic.PAYMENT_SIGNING_SECRET },
    { VITE_STRIPE_SECRET_KEY: testKey },
  ])
    probe(fields);
  probe({}, ['--url', synthetic.APP_URL], 2);
});

it('reads credentials from a mounted file and gives the environment precedence over .env', () => {
  const dir = mkdtempSync(join(cwd, 'mount-'));
  writeFileSync(join(dir, 'adc.json'), synthetic.FIREBASE_SERVICE_ACCOUNT_JSON, { mode: 0o600 });
  writeFileSync(join(dir, '.env'), 'STRIPE_SECRET_KEY=' + testKey + '\nNODE_ENV=production\n', {
    mode: 0o600,
  });
  probe({ FIREBASE_SERVICE_ACCOUNT_JSON: '', GOOGLE_APPLICATION_CREDENTIALS: 'adc.json' }, [], 0, dir);
  probe({ STRIPE_SECRET_KEY: undefined }, ['--test'], 0, dir);
  probe({ STRIPE_SECRET_KEY: '' }, ['--test'], 1, dir);
});
