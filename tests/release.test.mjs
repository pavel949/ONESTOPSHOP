import {checkMarket} from '../scripts/market-accept.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { sourceId, verify } from '../scripts/release.mjs';

test('built API and rendered homepage identify the same checkout', async () => {
  const id = sourceId();
  const port = '38912';
  const origin = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['dist/server.cjs'], {
    env: { K_REVISION:'test-revision', PATH:process.env.PATH, PORT:port, NODE_ENV:'production', DOTENV_CONFIG_PATH:'/dev/null' },
    stdio:'ignore',
  });
  try {
    for (let i = 0; i < 100; i++) {
      assert.equal(child.exitCode, null);
      if (await fetch(origin+'/healthz').then(r=>r.ok,()=>false)) break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    await verify(origin,id);
    await checkMarket(origin,id);
    for (const [path,language,expected] of [['/','en-US','en'],['/','ru-RU,en;q=0.8','ru'],['/?lang=en','ru','en'],['/?lang=ru','en','ru']]) {
      const result = await fetch(origin+path,{headers:{'Accept-Language':language}});
      if (path === '/') assert.match(result.headers.get('vary'), /Accept-Language/i);
      assert.ok((await result.text()).includes('<html lang="'+expected+'"'));
    }
    await assert.rejects(verify(origin,'0'.repeat(64)), /mismatch .*api/);
    const response = await fetch(origin+'/api/release');
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.deepEqual(await response.json(),{sourceId:id,revision:'test-revision'});
  } finally {
    child.kill();
  }
});

test('reject stale UI, redirects and insecure remote URLs', async () => {
  const id = sourceId();
  const server = createServer((req,res)=>{
    if (req.url === '/') res.end('<html>old</html>');
    else res.end(JSON.stringify({sourceId:id}));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const url = 'http://127.0.0.1:'+server.address().port;
    await assert.rejects(verify(url,id),/Release mismatch \/$/);
    server.removeAllListeners('request');
    server.on('request',(_,res)=>res.writeHead(302,{location:'/'}).end());
    await assert.rejects(verify(url,id));
    await assert.rejects(verify('http://example.test',id),/HTTPS/);
  } finally { server.close(); }
});

test('both release paths run the server with the same settings, magazine saving included', async () => {
  const { readFileSync } = await import('node:fs');
  const settings = (file) => readFileSync(file, 'utf8').match(/^ENV .*$/gm);
  assert.deepEqual(settings('Dockerfile'), ['ENV NODE_ENV=production', 'ENV LIFESTYLE_CMS_ENABLED=true']);
  assert.deepEqual(settings('scripts/publish104.mjs'), settings('Dockerfile'));
});
