import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

// Use the same middleware and config as the preview, without touching real app files.
test('AI Studio serves edits on manual refresh while hot updates stay off', async t => {
  const root = await mkdtemp(join(tmpdir(), 'studio-refresh-'));
  const previous = process.env.DISABLE_HMR;
  process.env.DISABLE_HMR = 'true';
  t.after(async () => {
    if (previous === undefined) delete process.env.DISABLE_HMR;
    else process.env.DISABLE_HMR = previous;
    await rm(root, { recursive: true, force: true });
  });
  const file = join(root, 'marker.ts');
  const write = value => writeFile(file, 'export const version: string = ' + JSON.stringify(value) + ';\n');
  const initial = randomUUID(), edited = randomUUID();
  await write(initial);
  const vite = await createViteServer({
    root,
    configFile: fileURLToPath(new URL('../vite.config.ts', import.meta.url)),
    server: { middlewareMode: true },
    appType: 'spa',
    optimizeDeps: { noDiscovery: true, include: [] },
    logLevel: 'error',
  });
  const server = createServer(vite.middlewares);
  try {
    assert.equal(vite.config.server.hmr, false);
    assert.equal(vite.config.server.ws, false);
    assert.notEqual(vite.config.server.watch?.usePolling, true);
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/marker.ts';
    const refresh = async () => {
      const response = await fetch(url, { cache: 'no-store' });
      assert.equal(response.status, 200);
      return response.text();
    };
    assert.ok((await refresh()).includes(initial));
    await write(edited);
    // Allow filesystem notifications to arrive, without a cache-busting URL.
    let body;
    const deadline = Date.now() + 5000;
    do {
      await delay(75);
      body = await refresh();
    } while (!body.includes(edited) && Date.now() < deadline);
    assert.ok(body.includes(edited), 'Vite returned the stale module after an explicit refresh');
    assert.ok(!body.includes(initial));
  } finally {
    server.close();
    await vite.close();
  }
});

test('AI Studio preview starts with the normal server and isolates live integrations', async t => {
  const portProbe = createServer();
  portProbe.listen(0, '127.0.0.1');
  await once(portProbe, 'listening');
  const {port} = portProbe.address();
  await new Promise((resolve, reject) => portProbe.close(error => error ? reject(error) : resolve()));

  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    env: {
      PATH: process.env.PATH, PORT: String(port), NODE_ENV: 'development',
      DOTENV_CONFIG_PATH: '/dev/null', AI_STUDIO_PREVIEW: 'true', DISABLE_HMR: 'true',
      FIREBASE_SERVICE_ACCOUNT_JSON: 'synthetic-invalid-credentials',
      GOOGLE_MAPS_API_KEY: 'synthetic-maps-key', ALLOW_SIMULATED_PAYMENTS: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let diagnostics = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-4000); });
  }
  t.after(() => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const exited = once(child, 'exit');
    child.kill();
    return exited;
  });
  const request = (path, options = {}) => fetch('http://127.0.0.1:' + port + path, {
    ...options, signal: AbortSignal.timeout(5000),
  });
  let health;
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    assert.equal(child.exitCode, null, diagnostics);
    health = await request('/healthz').catch(() => undefined);
    if (health?.ok) break;
    await delay(250);
  }
  assert.ok(health?.ok, 'AI Studio preview failed to start: ' + diagnostics);
  assert.equal(health.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal((await request('/readyz')).status, 503);
  assert.equal((await request('/')).status, 200);
  const config = await request('/api/public-config').then(r => r.json());
  assert.equal(config.mapsApiKey, '');
  assert.deepEqual(
    Object.fromEntries(Object.entries(config.paymentRails).filter(([key]) => key !== 'thbPerUsd')),
    {promptPay: false, bankWire: null, demo: false, managerInvoice: false, directSupplier: false, card: false},
  );
  assert.deepEqual(await request('/api/lifestyle/phuket/articles?lang=en').then(r => r.json()), {articles: [], nextCursor: null});
  for (const path of ['/api/payments/session', '/api/stripe/webhook', '/api/gemini/chat', '/api/editorial/lifestyle/phuket/articles']) {
    assert.equal((await request(path, {method: 'POST'})).status, 403, path);
  }
});
