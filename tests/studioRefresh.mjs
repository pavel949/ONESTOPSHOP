import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
