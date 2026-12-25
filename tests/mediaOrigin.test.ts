import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { mediaOrigin, parseMediaOrigin, rewriteMedia } from '../scripts/mediaOrigin.ts';
import { LIMITS, selectRuntime, studioEdits } from '../scripts/aistudio-export.mjs';

const O = 'https://storage.googleapis.com/oss-media';

test('rewrites every quoted media literal form, nothing else', () => {
  const src = `a="/bang/homes/x.webp";b='/bang/common/'+id;c=\`/bang/homes/\${p}-1.webp\`;` +
    `d="/assets/x.js";e=/\\/bang\\/homes\\//.test(s);f="https://cdn.example/bang/x.webp";g="/bangkok/x"`;
  assert.equal(rewriteMedia(src, O),
    `a="${O}/bang/homes/x.webp";b='${O}/bang/common/'+id;c=\`${O}/bang/homes/\${p}-1.webp\`;` +
    `d="/assets/x.js";e=/\\/bang\\/homes\\//.test(s);f="https://cdn.example/bang/x.webp";g="/bangkok/x"`);
  assert.equal(rewriteMedia('{"image": "/bang/homes/a.webp"}', O), `{"image": "${O}/bang/homes/a.webp"}`);
});

test('origin must be plain https; env wins; absent means local', () => {
  assert.equal(parseMediaOrigin(O + '/'), O);
  assert.equal(parseMediaOrigin(''), undefined);
  for (const bad of ['http://x.test', 'https://u:p@x.test', 'https://x.test/?a=1', 'javascript:alert(1)'])
    assert.throws(() => parseMediaOrigin(bad));
  assert.equal(mediaOrigin('/nonexistent', { MEDIA_ORIGIN: O }), O);
  assert.equal(mediaOrigin('/nonexistent', {}), undefined);
  // The server parses the same variable at start-up, so 'local' must be valid there too.
  assert.equal(parseMediaOrigin('local'), undefined);
  assert.equal(mediaOrigin(process.cwd(), { MEDIA_ORIGIN: 'local' }), undefined);
});

test('MEDIA_ORIGIN=local ignores the committed media.json, so offline tests use public/', () => {
  assert.equal(parseMediaOrigin('local'), undefined);
  assert.equal(mediaOrigin(process.cwd(), { MEDIA_ORIGIN: 'local' }), undefined);
});

test('AI Studio snapshot holds runtime only and stays inside import limits', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).trim().split('\n');
  const runtime = selectRuntime(files);
  assert.ok(runtime.length + 1 <= LIMITS.files, `${runtime.length} files`);
  for (const f of ['server.ts', 'package.json', 'package-lock.json', 'scripts/build.mjs', 'scripts/release.mjs', 'src/main.tsx'])
    assert.ok(runtime.includes(f), f);
  assert.ok(!runtime.some(f => /^(docs|tests|public\/bang)\/|^\.github\/|^\.env$/.test(f)));
});

test('AI Studio snapshot carries every local file its code imports', () => {
  const runtime = new Set<string>(selectRuntime(execFileSync('git', ['ls-files'], { encoding: 'utf8' }).trim().split('\n')));
  const missing: string[] = [];
  for (const file of runtime) {
    if (!/\.(tsx?|mjs)$/.test(file)) continue;
    for (const { fileName } of ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles) {
      if (!fileName.startsWith('.')) continue;
      const base = posix.join(posix.dirname(file), fileName.split('?')[0]);
      if (!['', '.ts', '.tsx', '.mjs', '.json', '/index.ts', '/index.tsx'].some(end => runtime.has(base + end)))
        missing.push(`${file} -> ${fileName}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('srcset: guide copies always, catalogue copies only with media variants', async () => {
  const { srcSetFor, responsive } = await import('../src/utils/responsiveImage.ts');
  assert.equal(srcSetFor('/guides/surin.webp'), '/guides/surin.w480.webp 480w, /guides/surin.webp 1200w');
  assert.equal(srcSetFor('/guides/surin.w480.webp'), undefined);
  // No __MEDIA_VARIANTS__ outside a Vite build with an origin: originals only.
  assert.equal(srcSetFor('/bang/homes/sudara-2.webp'), undefined);
  assert.equal(srcSetFor('https://cdn.example/bang/x.jpg'), undefined);
  assert.equal(srcSetFor(undefined), undefined);
  assert.deepEqual(responsive('/demo/p01.webp', '50vw'), { src: '/demo/p01.webp' });
  (globalThis as { __MEDIA_VARIANTS__?: boolean }).__MEDIA_VARIANTS__ = true;
  const fresh = await import('../src/utils/responsiveImage.ts?variants' as string) as typeof import('../src/utils/responsiveImage.ts');
  assert.equal(fresh.srcSetFor('https://cdn.example/bang/common/a/320.webp'),
    'https://cdn.example/bang/common/a/320.w480.webp 480w, https://cdn.example/bang/common/a/320.w960.webp 960w');
  assert.deepEqual(fresh.responsive('https://cdn.example/bang/l/2gd-1.jpg', '80vw').sizes, '80vw');
});

test('a new snapshot reports AI Studio edits it would lose, and lets through edits main already has', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'studio-edits-'));
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@x.test', '-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8' }).trim();
  const commit = (subject: string, files: Record<string, string>) => {
    for (const [name, body] of Object.entries(files)) writeFileSync(join(cwd, name), body);
    git('add', '-A'); git('commit', '-qm', subject);
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '-q');
    const first = commit('AI Studio snapshot of aaa', { a: '1', b: '1' });
    const edited = commit('Update a from AI Studio', { a: 'studio' });
    const ported = commit('main with the edit', { a: 'studio', b: '2' });
    const without = commit('main without the edit', { a: '2', b: '2' });
    assert.deepEqual(studioEdits(edited, without, cwd), ['a']);
    assert.deepEqual(studioEdits(edited, ported, cwd), []);
    assert.deepEqual(studioEdits(first, without, cwd), []);
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});
