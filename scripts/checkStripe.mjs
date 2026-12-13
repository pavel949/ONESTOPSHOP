// Offline release gate only. Never import the server, initialize an SDK or print input values.
import { createPrivateKey } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isIP } from 'node:net';
import { parseEnv } from 'node:util';

function publicOrigin(value) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return (
      url.protocol === 'https:' &&
      [url.origin, url.origin + '/'].includes(value) &&
      !isIP(host) &&
      host.includes('.') &&
      !host.endsWith('.') &&
      !/(^|\.)(localhost|local|internal|invalid|test|example|example\.(com|net|org))$/.test(host)
    );
  } catch {
    return false;
  }
}

function adminCredentials(env) {
  if (env.K_SERVICE && env.K_REVISION && !env.FIREBASE_SERVICE_ACCOUNT_JSON && !env.GOOGLE_APPLICATION_CREDENTIALS) return true;
  try {
    let raw = env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) {
      const path = env.GOOGLE_APPLICATION_CREDENTIALS;
      if (!path || path.startsWith('//') || path.includes('\\\\')) return false;
      const file = statSync(path);
      if (!file.isFile() || file.size > 1048576) return false;
      raw = readFileSync(path, 'utf8');
    }
    const key = JSON.parse(raw);
    if (!env.FIREBASE_SERVICE_ACCOUNT_JSON && key.type === 'external_account') {
      // Workload identity federation. Inspect the schema only. Do not load the source token.
      return Boolean(key.audience && key.subject_token_type && key.token_url && key.credential_source);
    }
    const project =
      env.LEDGER_PROJECT_ID ||
      JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8')).projectId;
    return (
      key.type === 'service_account' &&
      key.project_id === project &&
      /^[^\s@]+@[^\s@]+$/.test(key.client_email) &&
      typeof key.private_key === 'string' &&
      createPrivateKey(key.private_key).asymmetricKeyType === 'rsa'
    );
  } catch {
    return false;
  }
}

function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--test')) {
    console.error('Usage: node scripts/checkStripe.mjs [--test]');
    return 2;
  }
  const test = args[0] === '--test';
  let file = {};
  try {
    file = parseEnv(readFileSync('.env', 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const env = { ...file, ...process.env };
  const api = env.STRIPE_SECRET_KEY || '';
  const hook = env.STRIPE_WEBHOOK_SECRET || '';
  const signing = env.PAYMENT_SIGNING_SECRET || '';
  console.log('Offline configuration only. Stripe mode requested: ' + (test ? 'test' : 'live'));
  const checks = [
    ['NODE_ENV production', env.NODE_ENV === 'production'],
    ['Firebase emulators disabled', !env.FIRESTORE_EMULATOR_HOST && !env.FIREBASE_AUTH_EMULATOR_HOST],
    ['Firebase Admin local credential format', adminCredentials(env)],
    [
      'ALLOW_SIMULATED_PAYMENTS disabled',
      !env.ALLOW_SIMULATED_PAYMENTS || env.ALLOW_SIMULATED_PAYMENTS === 'false',
    ],
    ['APP_URL public HTTPS origin', publicOrigin(env.APP_URL)],
    [
      'STRIPE_SECRET_KEY mode and format',
      (test ? /^sk_test_[a-zA-Z0-9]{16,}$/ : /^sk_live_[a-zA-Z0-9]{16,}$/).test(api),
    ],
    ['STRIPE_WEBHOOK_SECRET format', /^whsec_[a-zA-Z0-9]{16,}$/.test(hook)],
    [
      'PAYMENT_SIGNING_SECRET independent and at least 32 characters',
      signing.trim().length >= 32 && signing !== api && signing !== hook,
    ],
    [
      'No Stripe or signing secrets in VITE_ variables',
      !Object.keys(env).some(
        (name) =>
          name.startsWith('VITE_') &&
          env[name] &&
          (/^\s*(sk_(live|test)_|whsec_)/.test(env[name]) ||
            [api, hook, signing].some((value) => value && env[name].includes(value))),
      ),
    ],
  ];
  for (const [label, ok] of checks) console.log((ok ? 'PASS ' : 'FAIL ') + label);
  console.log('NOT TESTED Stripe account, webhook delivery, Firebase access, payments and refunds');
  return checks.every(([, ok]) => ok) ? 0 : 1;
}
try {
  process.exitCode = main(process.argv.slice(2));
} catch {
  console.error('FAIL local configuration unreadable');
  process.exitCode = 1;
}
