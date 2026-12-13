// Never start the app or contact external services without an explicit deployed check.
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { parse as parseEnv } from 'dotenv';
import { isIP } from 'node:net';
import { pathToFileURL } from 'node:url';
import { sourceId } from './release.mjs';
const read = (file) => readFileSync(file, 'utf8');
const bank = [
  'BANK_WIRE_BANK_NAME',
  'BANK_WIRE_ACCOUNT_NAME',
  'BANK_WIRE_ACCOUNT_NUMBER',
  'BANK_WIRE_SWIFT',
];
const secrets = [
  'FIREBASE_SERVICE_ACCOUNT_JSON',
  'PAYMENT_SIGNING_SECRET',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'GEMINI_API_KEY',
];
export function plan(e, project) {
  const checks = {};
  const has = (k) => !!e[k]?.trim();
  const wire = bank.some(has),
    card = has('STRIPE_SECRET_KEY') || has('STRIPE_WEBHOOK_SECRET');
  checks.production =
    e.NODE_ENV === 'production' &&
    (!e.ALLOW_SIMULATED_PAYMENTS || e.ALLOW_SIMULATED_PAYMENTS === 'false') &&
    ![
      'FIRESTORE_EMULATOR_HOST',
      'FIREBASE_AUTH_EMULATOR_HOST',
      'FIREBASE_STORAGE_EMULATOR_HOST',
      'STORAGE_EMULATOR_HOST',
      'FIREBASE_EMULATOR_HUB',
    ].some(has) &&
    e.VITE_CATALOG_PREVIEW !== 'true' &&
    e.NODE_TLS_REJECT_UNAUTHORIZED !== '0';
  checks.project = !has('LEDGER_PROJECT_ID') || e.LEDGER_PROJECT_ID === project;
  checks.credentials =
    has('FIREBASE_SERVICE_ACCOUNT_JSON') !==
    (has('GOOGLE_APPLICATION_CREDENTIALS') || (has('K_SERVICE') && has('K_REVISION')));
  checks.signing =
    has('PAYMENT_SIGNING_SECRET') &&
    e.PAYMENT_SIGNING_SECRET.trim().length >= 32 &&
    new Set(e.PAYMENT_SIGNING_SECRET.trim()).size >= 8;
  checks.private = !Object.entries(e).some(
    ([k, v]) =>
      k.startsWith('VITE_') &&
      v &&
      (/PRIVATE KEY|sk_(live|test)_|whsec_/.test(v) ||
        secrets.some((name) => has(name) && v.includes(e[name]))),
  );
  checks.hold =
    !has('DIRECT_REQUEST_HOLD_MINUTES') ||
    (/^\d+$/.test(e.DIRECT_REQUEST_HOLD_MINUTES) &&
      +e.DIRECT_REQUEST_HOLD_MINUTES >= 1 &&
      +e.DIRECT_REQUEST_HOLD_MINUTES <= 43200);
  checks.rate = !wire || (has('THB_PER_USD') && bank.every(has));
  checks.stripe =
    !card || (has('STRIPE_SECRET_KEY') && has('STRIPE_WEBHOOK_SECRET'));
  try {
    const url = new URL(e.APP_URL);
    checks.origin =
      url.protocol === 'https:' &&
      [url.origin, url.origin + '/'].includes(e.APP_URL) &&
      !isIP(url.hostname) &&
      url.hostname.includes('.') &&
      !/(^|\.)(localhost|invalid|test|example|example\.com)$/.test(
        url.hostname,
      );
  } catch {
    checks.origin = false;
  }
  return { checks, wire, card };
}
function main(args) {
  if (
    args.length > 1 ||
    (args.length && !['--template', '--deployed'].includes(args[0]))
  )
    throw Error();
  let ok = true;
  function mark(label, result) {
    console.log((result ? 'PASS ' : 'BLOCKED ') + label);
    if (!result) ok = false;
  }
  function run(file, args = [], env = process.env) {
    return (
      spawnSync(process.execPath, ['scripts/' + file + '.mjs', ...args], {
        encoding: 'utf8',
        timeout: 90000,
        env,
      }).status === 0
    );
  }
  const template = parseEnv(read('.env.example'));
  mark(
    'template',
    [
      ...bank,
      ...secrets,
      'APP_URL',
      'GOOGLE_MAPS_API_KEY',
      'ADMIN_EMAILS',
      'ALLOW_SIMULATED_PAYMENTS',
      'THB_PER_USD',
    ].every((k) => Object.hasOwn(template, k)) &&
      [...bank, ...secrets].every((k) => !template[k]),
  );
  mark(
    'Firebase manifest',
    run('checkFirebaseTarget', ['--config', 'firebase.target.json']),
  );
  mark(
    'text PDF tools',
    spawnSync(
      '/usr/bin/prlimit',
      ['--as=268435456', '--cpu=5', '--', '/usr/bin/pdftotext', '-v'],
      { timeout: 5000, env: { LANG: 'C.UTF-8' } },
    ).status === 0,
  );
  const source = sourceId();
  mark(
    'current API build',
    existsSync('dist/server.cjs') && read('dist/server.cjs').includes(source),
  );
  mark(
    'current client build',
    existsSync('dist/index.html') &&
      read('dist/index.html').includes(
        'name="oss-release" content="' + source + '"',
      ),
  );
  if (args[0] === '--template') {
    console.log(
      'Local template only. No runtime credentials or deployments checked.',
    );
    return ok;
  }
  const e = {
    ...(existsSync('.env') ? parseEnv(read('.env')) : {}),
    ...process.env,
  };
  const { wire, card, checks } = plan(
    e,
    JSON.parse(read('firebase-applet-config.json')).projectId,
  );
  for (const [k, v] of Object.entries(checks)) mark(k, v);
  mark(
    'settlement configuration',
    run('check-settlement', wire ? [] : ['--without-bank'], e),
  );
  if (card) mark('live Stripe format', run('checkStripe', [], e));
  for (const [name, v] of Object.entries({
    bank: wire,
    card,
    ai: !!e.GEMINI_API_KEY,
    maps: !!e.GOOGLE_MAPS_API_KEY,
  }))
    console.log((v ? 'CONFIGURED ' : 'OFF ') + name);
  if (args[0] === '--deployed' && ok) {
    mark(
      'published rules and indexes',
      run(
        'checkFirebaseTarget',
        [
          '--config',
          'firebase.target.json',
          '--cloud',
          '--project',
          JSON.parse(read('firebase-applet-config.json')).projectId,
          '--database',
          JSON.parse(read('firebase.target.json')).firestore.database,
        ],
        e,
      ),
    );
    mark('client and API release', run('release', [e.APP_URL], e));
    mark(
      'readiness',
      run(
        'checkReadiness',
        [
          '--url',
          e.APP_URL,
          '--require',
          [
            'direct',
            wire && 'bank',
            card && 'card',
            e.GOOGLE_MAPS_API_KEY && 'maps',
          ]
            .filter(Boolean)
            .join(','),
        ],
        e,
      ),
    );
    if (wire)
      mark(
        'published bank details',
        run('check-settlement', ['--url', e.APP_URL], e),
      );
  }
  console.log(
    'Configuration checks only. No proof of payments, recovery or business acceptance.',
  );
  return ok;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (!main(process.argv.slice(2))) process.exitCode = 1;
  } catch {
    console.error('Launch check failed. Verify configuration and flags.');
    process.exitCode = 2;
  }
}
