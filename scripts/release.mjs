import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

// Deliberate allowlist. Never hash environment files, private credentials or generated output.
export function sourceId(root = process.cwd()) {
  const files = ['index.html','server.ts','vite.config.ts','tsconfig.json','package.json',
    'storage.rules','firestore.rules','firebase.target.json','scripts/release.mjs','scripts/build.mjs','firebase-applet-config.json'];
  for (const optional of ['package-lock.json','bun.lock','scripts/localizeJsx.ts','scripts/mediaOrigin.ts','scripts/siteTexts.ts','public/myuno.svg']) {
    if (existsSync(join(root, optional))) files.push(optional);
  }
  for (const folder of ['src','server','public/guides']) {
    const base = join(root, folder);
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base, {recursive:true, withFileTypes:true})) {
      if (entry.isFile() && /\.(tsx?|css|webp|jpg|png|svg|woff2|json)$/.test(entry.name))
        files.push(relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'));
    }
  }
  const hash = createHash('sha256');
  for (const file of files.sort()) {
    const body = readFileSync(join(root, file));
    hash.update(JSON.stringify([file,body.length])).update(body);
  }
  return hash.digest('hex');
}

export async function verify(origin, expected = sourceId()) {
  const url = new URL(origin);
  if (![url.origin, url.origin+'/'].includes(origin) ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')))
    throw Error('Use an HTTPS origin or HTTP loopback');
  for (const path of ['/api/release','/']) {
    const response = await fetch(new URL(path,url), {redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (response.status !== 200) throw Error('Unavailable '+path);
    const body = await response.text();
    const valid = path === '/' ? body.includes('<meta name="oss-release" content="'+expected+'">')
      : JSON.parse(body).sourceId === expected;
    if (!valid) throw Error('Release mismatch '+path);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const id = sourceId();
  console.log('OneStopShop source',id);
  if (process.argv[2]) {
    try { await verify(process.argv[2], id); console.log('Client and API match'); }
    catch { console.error('Release verification failed. Check origin, build and API.'); process.exitCode = 1; }
  }
}
