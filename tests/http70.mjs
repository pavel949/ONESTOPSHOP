import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
const origin = 'http://127.0.0.1:3470';
const server = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  env: {
    PATH: process.env.PATH,
    NODE_ENV: 'production',
    PORT: '3470',
    APP_URL: origin,
  },
  stdio: 'inherit',
});
try {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(origin);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  for (const slug of [
    'real-estate',
    'real-estate/new-developments',
    'experiences/restaurants',
    'experiences/yachts',
    'services/car-rental',
    'services/flowers',
  ]) {
    const path = '/phuket/' + slug;
    const res = await fetch(origin + path + '?lang=ru');
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(html.includes(path + '?lang=ru'), path);
    console.log('PASS', path);
  }
  for (const path of ['/demo/p08.webp', '/demo/p00.webp', '/demo/c15.webp']) {
    const res = await fetch(origin + path);
    assert.equal(res.headers.get('content-type'), 'image/webp');
  }
  assert.equal((await fetch(origin + '/phuket/services/yachts')).status, 404);
  console.log('PASS images and unknown page');
} finally {
  server.kill();
}
