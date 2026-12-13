// Read-only preflight. Diagnostics must never include environment values, responses or errors.
import { createPrivateKey } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';

function check(name, ok) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name);
  if (!ok) process.exitCode = 1;
}

function origin(raw, local = false) {
  try {
    const u = new URL(raw);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    if (u.username || u.password || u.search || u.hash || u.pathname !== '/') return null;
    if (u.protocol === 'https:' || (local && loopback && u.protocol === 'http:')) return u.origin;
  } catch { /* invalid origin */ }
  return null;
}

function credentials(env) {
  if (env.K_SERVICE && env.K_REVISION && !env.FIREBASE_SERVICE_ACCOUNT_JSON && !env.GOOGLE_APPLICATION_CREDENTIALS) return true;
  try {
    const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const key = JSON.parse(raw || readFileSync(env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
    if (!raw && key.type === 'external_account') {
      return Boolean(key.audience && key.subject_token_type && key.token_url && key.credential_source);
    }
    const app = JSON.parse(readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
    return key.type === 'service_account' && key.project_id === (env.LEDGER_PROJECT_ID || app.projectId)
      && /^[^\s@]+@[^\s@]+$/.test(key.client_email)
      && typeof key.private_key === 'string' && createPrivateKey(key.private_key).asymmetricKeyType === 'rsa';
  } catch { return false; }
}

async function getJson(base, path) {
  try {
    const res = await fetch(base + path, {
      redirect: 'error', signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' },
    });
    if (res.status === 200 && res.headers.get('content-type')?.includes('application/json')) return await res.json();
  } catch { /* no server details or transport errors in logs */ }
  return null;
}

async function run() {
  const args = process.argv.slice(2);
  const noBank = args.length===1 && args[0]==="--without-bank";
  const base = args.length === 2 && args[0] === '--url' && origin(args[1], true);
  if (args.length && !base && !noBank) {
    console.error('Usage: node scripts/check-settlement.mjs [--url https://host]');
    process.exitCode = 2;
    return;
  }
  let file = {};
  try { file = parse(readFileSync('.env')); }
  catch (err) { if (err.code !== 'ENOENT') check('.env readable', false); }
  const env = { ...file, ...process.env };
  const value = key => env[key]?.trim() || '';
  check('NODE_ENV production', env.NODE_ENV === 'production');
  check('Firebase emulators disabled', !env.FIRESTORE_EMULATOR_HOST && !env.FIREBASE_AUTH_EMULATOR_HOST);
  check('ALLOW_SIMULATED_PAYMENTS disabled', !env.ALLOW_SIMULATED_PAYMENTS || env.ALLOW_SIMULATED_PAYMENTS === 'false');
  check('Firebase Admin credentials (local format only)', credentials(env));
  check('PAYMENT_SIGNING_SECRET length', value('PAYMENT_SIGNING_SECRET').length >= 32);
  const days = Number(env.DIRECT_COMMISSION_DAYS ?? 7);
  check('DIRECT_COMMISSION_DAYS integer 1..365', Number.isInteger(days) && days >= 1 && days <= 365);
  if (env.APP_URL) check('APP_URL HTTPS origin', origin(env.APP_URL));
  if (env.ADMIN_EMAILS) check('ADMIN_EMAILS format', env.ADMIN_EMAILS.split(',').every(v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())));
  if (env.THB_PER_USD) check('THB_PER_USD range', +env.THB_PER_USD >= 10 && +env.THB_PER_USD <= 100);
  const fields = {
    bankName: 'BANK_WIRE_BANK_NAME', swiftCode: 'BANK_WIRE_SWIFT',
    accountName: 'BANK_WIRE_ACCOUNT_NAME', accountNumber: 'BANK_WIRE_ACCOUNT_NUMBER',
  };
  if(noBank){
    check('Bank details absent',Object.values(fields).every(k=>!value(k)));
    return;
  }
  for (const key of Object.values(fields)) {
    const v = value(key);
    let valid = Boolean(v) && !/^demo\b/i.test(v);
    if (key === 'BANK_WIRE_SWIFT') valid = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(v) && v !== 'DEMOTHBK';
    if (key === 'BANK_WIRE_ACCOUNT_NUMBER') valid = /[1-9a-z]/i.test(v);
    check(key, valid);
  }
  if (!base) return;
  const ready = await getJson(base, '/readyz');
  check('/readyz', ready?.ok === true);
  const rails = (await getJson(base, '/api/public-config'))?.paymentRails;
  check('paymentRails.demo disabled', rails?.demo === false);
  check('paymentRails.directSupplier', rails?.directSupplier === true);
  check('paymentRails.bankWire matches local configuration',
    Object.entries(fields).every(([field, key]) => value(key) && rails?.bankWire?.[field] === value(key)));
}

run().catch(() => check('Settlement configuration check', false));
