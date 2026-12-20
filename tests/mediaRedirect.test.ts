import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import express from 'express';
import {mediaBase, mediaTarget, registerMediaRedirect} from '../server/mediaRedirect';

test('media base accepts only a clean https origin', () => {
  assert.equal(mediaBase({}), null);
  assert.equal(mediaBase({MEDIA_BASE_URL: 'http://storage.googleapis.com/b'}), null);
  assert.equal(mediaBase({MEDIA_BASE_URL: 'https://storage.googleapis.com/b?x=1'}), null);
  assert.equal(mediaBase({MEDIA_BASE_URL: 'not a url'}), null);
  assert.equal(mediaBase({MEDIA_BASE_URL: 'https://storage.googleapis.com/onestopshop-media/'}),
    'https://storage.googleapis.com/onestopshop-media');
});

test('only catalogue media paths are redirected', () => {
  const base = 'https://storage.googleapis.com/m';
  assert.equal(mediaTarget(base, '/bang/homes/sudara-1.webp'), base + '/bang/homes/sudara-1.webp');
  assert.equal(mediaTarget(base, '/bang/common/the-base-cherngtalay/3.webp'), base + '/bang/common/the-base-cherngtalay/3.webp');
  assert.equal(mediaTarget(base, '/bang/layantara/pool.mp4'), base + '/bang/layantara/pool.mp4');
  assert.equal(mediaTarget(base, '/bang/../server.ts'), null);
  assert.equal(mediaTarget(base, '/bang/homes/x.html'), null);
  assert.equal(mediaTarget(base, '/api/bang/homes/x.webp'), null);
  assert.equal(mediaTarget(null, '/bang/homes/x.webp'), null);
});

test('a local copy wins, a missing file redirects, no base changes nothing', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'media-'));
  mkdirSync(path.join(root, 'bang/homes'), {recursive: true});
  writeFileSync(path.join(root, 'bang/homes/local-1.webp'), 'x');
  const serve = async (env: NodeJS.ProcessEnv) => {
    const app = express();
    registerMediaRedirect(app, root, env);
    app.get(/.*/, (_req, res) => res.status(200).send('static'));
    const server = app.listen(0);
    const port = (server.address() as {port: number}).port;
    const get = (p: string) => fetch('http://127.0.0.1:' + port + p, {redirect: 'manual'});
    return {get, close: () => server.close()};
  };
  const on = await serve({MEDIA_BASE_URL: 'https://storage.googleapis.com/m'});
  try {
    assert.equal((await on.get('/bang/homes/local-1.webp')).status, 200);
    const moved = await on.get('/bang/homes/remote-1.webp');
    assert.equal(moved.status, 301);
    assert.equal(moved.headers.get('location'), 'https://storage.googleapis.com/m/bang/homes/remote-1.webp');
  } finally { on.close(); }
  const off = await serve({});
  try {
    assert.equal((await off.get('/bang/homes/remote-1.webp')).status, 200);
  } finally { off.close(); }
});
