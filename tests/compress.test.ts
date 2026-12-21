import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { gunzipSync, brotliDecompressSync } from 'node:zlib';
import express from 'express';
import { compressText } from '../server/compress';
import { registerSeoRoutes } from '../server/seo';

const big = JSON.stringify({ rows: Array.from({ length: 200 }, (_, i) => ({ id: i, name: 'row ' + i })) });
function serve(app: express.Express) {
  return new Promise<{ url: string; close: () => void }>((resolve) => {
    const server = http.createServer(app).listen(0, '127.0.0.1', () => {
      const port = (server.address() as { port: number }).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => server.close() });
    });
  });
}

test('large JSON and HTML are compressed with gzip or Brotli; small or media bodies are not', async () => {
  const app = express();
  app.use(compressText());
  app.get('/json', (_q, r) => r.json(JSON.parse(big)));
  app.get('/html', (_q, r) => r.type('html').send('<main>' + big + '</main>'));
  app.get('/tiny', (_q, r) => r.type('html').send('<p>ok</p>'));
  app.get('/media', (_q, r) => r.type('image/svg+xml').send(big));
  app.get('/vary', (_q, r) => { r.setHeader('Vary', 'Accept-Language'); r.json(JSON.parse(big)); });
  app.get('/pre', (_q, r) => { r.setHeader('Content-Encoding', 'br'); r.setHeader('Content-Type', 'application/json'); r.end(Buffer.from(big)); });
  const s = await serve(app);
  try {
    const get = (p: string, enc: string) => new Promise<{ h: http.IncomingHttpHeaders; b: Buffer }>((res, rej) =>
      http.get(s.url + p, { headers: { 'accept-encoding': enc } }, (r) => { const c: Buffer[] = []; r.on('data', (d) => c.push(d)); r.on('end', () => res({ h: r.headers, b: Buffer.concat(c) })); }).on('error', rej));
    const gz = await get('/json', 'gzip');
    assert.equal(gz.h['content-encoding'], 'gzip');
    assert.equal(gunzipSync(gz.b).toString(), big);
    assert.match(String(gz.h.vary), /Accept-Encoding/);
    const br = await get('/html', 'gzip, br');
    assert.equal(br.h['content-encoding'], 'br');
    assert.equal(brotliDecompressSync(br.b).toString(), '<main>' + big + '</main>');
    assert.equal((await get('/tiny', 'gzip')).h['content-encoding'], undefined);
    assert.equal((await get('/media', 'gzip')).h['content-encoding'], undefined);
    const none = await get('/json', '');
    assert.equal(none.h['content-encoding'], undefined);
    assert.equal(none.b.toString(), big);
    const vary = await get('/vary', 'gzip');
    assert.equal(vary.h['content-encoding'], 'gzip');
    assert.equal(vary.h.vary, 'Accept-Language, Accept-Encoding');
    const pre = await get('/pre', 'gzip');
    assert.equal(pre.h['content-encoding'], 'br');
  } finally { s.close(); }
});

test('sitemap is rebuilt at most once per five minutes per origin', async () => {
  const app = express();
  let calls = 0;
  registerSeoRoutes(app, async () => { calls++; return []; }, undefined);
  const s = await serve(app);
  try {
    for (let i = 0; i < 3; i++) {
      const r = await fetch(s.url + '/sitemap.xml');
      assert.equal(r.status, 200);
      assert.match(String(r.headers.get('cache-control')), /max-age=300/);
      assert.match(await r.text(), /<urlset/);
    }
    assert.equal(calls, 1);
  } finally { s.close(); }
});
