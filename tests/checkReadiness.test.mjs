import { it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const script = fileURLToPath(new URL('../scripts/checkReadiness.mjs', import.meta.url));
const marker = randomBytes(24).toString('hex');
const bank = {
  bankName: 'Test Bank',
  accountName: 'Test Operator',
  accountNumber: marker,
  swiftCode: 'TESTTHBK',
};
const rails = {
  managerInvoice: true,
  directSupplier: true,
  card: false,
  bankWire: bank,
  demo: false,
  promptPay: false,
  thbPerUsd: 34.5,
};
function config(fields = {}) {
  return { mapsApiKey: '', paymentRails: { ...rails, ...fields } };
}
let respond;
const requests = [];
const server = createServer((req, res) => {
  requests.push([req.method, req.url, req.headers.authorization, req.headers.cookie]);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (respond?.(req.url, res)) return;
  res.end(JSON.stringify(req.url === '/api/public-config' ? config() : { ok: true }));
});
let origin;
before(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  origin = 'http://127.0.0.1:' + server.address().port;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function run(status, settings = [], handler = undefined, url = origin) {
  requests.length = 0;
  respond = handler;
  const outcome = await promisify(execFile)(process.execPath, [script, '--url', url, ...settings], {
    env: { PAYMENT_SIGNING_SECRET: marker },
    timeout: 6000,
  }).catch((e) => e);
  const output = outcome.stdout + outcome.stderr;
  assert.ok(!output.includes(marker) && !output.includes(origin), 'leaked diagnostics');
  assert.equal(outcome.code ?? 0, status);
  if (status === 2) {
    assert.equal(requests.length, 0);
    return;
  }
  const report = JSON.parse(outcome.stdout);
  assert.equal(report.ok, status === 0);
  assert.equal(report.checks.length, 3);
  assert.ok(report.checks.every((row) => Number.isFinite(row.ms)));
  assert.ok(requests.every(([method, , auth, cookie]) => method === 'GET' && !auth && !cookie));
  return report.checks.map((row) => row.result);
}
function publicConfig(data) {
  return (path, res) => path === '/api/public-config' && res.end(JSON.stringify(data));
}
it('checks exactly the three public routes, with optional launch requirements', async () => {
  assert.deepEqual(await run(0, ['--require', 'direct,bank']), ['ok', 'ok', 'ok']);
  assert.deepEqual(requests.map(([, path]) => path).sort(), ['/api/public-config', '/healthz', '/readyz']);
  assert.equal((await run(1, ['--require', 'card,maps']))[2], 'required_feature_unavailable');
  await run(
    0,
    ['--require', 'card,maps'],
    publicConfig({ ...config({ card: true }), mapsApiKey: 'AIza' + 'x'.repeat(35) }),
  );
});
it('rejects unsafe origins and invalid flags without sending requests or echoing input', async () => {
  for (const url of [
    origin + '/' + marker,
    origin + '?' + marker,
    origin + '#' + marker,
    origin.replace('://', '://' + marker + '@'),
    'http://example.invalid',
  ])
    await run(2, [], undefined, url);
  for (const args of [
    ['--timeout-ms', '0'],
    ['--timeout-ms', '30001'],
    ['--require', marker],
    ['--url', origin],
  ])
    await run(2, args);
});
it('reports 503, false health, HTML, cache failures and malformed JSON separately', async () => {
  assert.deepEqual(
    await run(1, [], (path, res) => {
      if (path === '/healthz') return res.end('{"ok":false}');
      if (path === '/readyz') {
        res.statusCode = 503;
        return res.end(marker);
      }
      res.setHeader('Content-Type', 'text/html');
      return res.end(marker);
    }),
    ['invalid_health', 'http', 'content_type'],
  );
  assert.deepEqual(
    await run(1, [], (path, res) => {
      if (path === '/healthz') res.removeHeader('Cache-Control');
      if (path === '/readyz') return res.end(JSON.stringify({ ok: true, extra: marker }));
      return res.end(marker);
    }),
    ['cache_policy', 'invalid_health', 'invalid_json'],
  );
});
it('blocks extra public fields, secret-like values, simulated checkout and incomplete payment details', async () => {
  for (const [data, reason] of [
    [{ ...config(), private: marker }, 'unexpected_fields'],
    [{ ...config(), mapsApiKey: 'sk_test_' + marker }, 'possible_secret'],
    [config({ demo: true }), 'demo_rail'],
    [config({ promptPay: true }), 'demo_rail'],
    [config({ managerInvoice: false }), 'manager_unavailable'],
    [config({ bankWire: { ...bank, accountNumber: '000' } }), 'invalid_bank'],
    [config({ card: 'true' }), 'invalid_rails'],
  ])
    assert.equal((await run(1, [], publicConfig(data)))[2], reason);
});
it('never follows redirects and stops large, stalled or interrupted responses', async () => {
  assert.deepEqual(
    await run(1, ['--timeout-ms', '500'], (path, res) => {
      if (path === '/healthz') {
        res.writeHead(302, { Location: origin + '/' + marker });
        return res.end();
      }
      if (path === '/readyz') {
        res.write('{"ok":');
        return true;
      }
      return res.end(marker.repeat(500));
    }),
    ['http', 'timeout', 'too_large'],
  );
  assert.equal(requests.length, 3);
  assert.deepEqual(
    await run(1, [], (_, res) => {
      res.destroy();
      return true;
    }),
    ['transport', 'transport', 'transport'],
  );
});
