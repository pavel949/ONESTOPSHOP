#!/usr/bin/env node
// Moves catalogue media (public/bang/**) to a public Cloud Storage bucket. See docs/media-storage.md.
//
//   node scripts/mediaSync.mjs manifest                 write media-manifest.json from public/bang
//   node scripts/mediaSync.mjs upload --bucket NAME     upload public/bang to gs://NAME/bang (needs gcloud login)
//   node scripts/mediaSync.mjs verify --base URL        check every manifest file is served at URL/bang/...
//
// `verify` is the gate before public/bang is removed from the repository: it fails if any file is
// missing or has a different size.
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const root = 'public/bang';
const manifestFile = 'media-manifest.json';
const cacheControl = 'public, max-age=86400';
const [command, ...rest] = process.argv.slice(2);
const flag = name => { const i = rest.indexOf('--' + name); return i >= 0 ? rest[i + 1] : undefined; };
const fail = message => { console.error(message); process.exit(1); };

function walk(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function manifest() {
  if (!existsSync(root)) fail(root + ' not found; run from the repository root before the files are removed.');
  const files = walk(root).filter(f => /\.(webp|jpe?g|png|mp4)$/i.test(f)).sort().map(f => ({
    path: '/' + path.relative('public', f).split(path.sep).join('/'),
    bytes: statSync(f).size,
    sha256: createHash('sha256').update(readFileSync(f)).digest('hex'),
  }));
  writeFileSync(manifestFile, JSON.stringify({cacheControl, files}, null, 1) + '\n');
  const total = files.reduce((s, f) => s + f.bytes, 0);
  console.log(`${manifestFile}: ${files.length} files, ${(total / 1048576).toFixed(1)} MB`);
}

function upload() {
  const bucket = flag('bucket');
  if (!bucket || !/^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/.test(bucket)) fail('Pass --bucket with a valid bucket name.');
  // No --delete-unmatched-destination-objects: uploading never removes anything from the bucket.
  execFileSync('gcloud', ['storage', 'rsync', root, `gs://${bucket}/bang`, '--recursive',
    `--cache-control=${cacheControl}`], {stdio: 'inherit'});
  console.log(`Uploaded. Next: node scripts/mediaSync.mjs verify --base https://storage.googleapis.com/${bucket}`);
}

async function verify() {
  const base = (flag('base') || '').replace(/\/+$/, '');
  if (!/^https:\/\/[^?#\s]+$/.test(base)) fail('Pass --base with an https URL, e.g. https://storage.googleapis.com/BUCKET');
  if (!existsSync(manifestFile)) fail(manifestFile + ' not found; run the manifest step first.');
  const {files} = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const problems = [];
  let next = 0;
  async function worker() {
    while (next < files.length) {
      const file = files[next++];
      try {
        const res = await fetch(base + file.path, {method: 'HEAD'});
        const size = Number(res.headers.get('content-length'));
        if (!res.ok) problems.push(`${res.status} ${file.path}`);
        else if (size !== file.bytes) problems.push(`size ${size} != ${file.bytes} ${file.path}`);
      } catch (error) {
        problems.push(`network ${file.path}`);
      }
    }
  }
  await Promise.all(Array.from({length: 16}, worker));
  if (problems.length) fail(`${problems.length} of ${files.length} files are not served correctly:\n` + problems.slice(0, 50).join('\n'));
  console.log(`All ${files.length} files are served from ${base}.`);
}

if (command === 'manifest') manifest();
else if (command === 'upload') upload();
else if (command === 'verify') await verify();
else fail('Usage: node scripts/mediaSync.mjs manifest | upload --bucket NAME | verify --base URL');
