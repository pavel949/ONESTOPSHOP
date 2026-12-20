import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { mediaOrigin, parseMediaOrigin, rewriteMedia } from '../scripts/mediaOrigin.ts';
import { LIMITS, selectRuntime } from '../scripts/aistudio-export.mjs';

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
});

test('AI Studio snapshot holds runtime only and stays inside import limits', () => {
  const files = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).trim().split('\n');
  const runtime = selectRuntime(files);
  assert.ok(runtime.length + 1 <= LIMITS.files, `${runtime.length} files`);
  for (const f of ['server.ts', 'package.json', 'package-lock.json', 'scripts/build.mjs', 'scripts/release.mjs', 'src/main.tsx'])
    assert.ok(runtime.includes(f), f);
  assert.ok(!runtime.some(f => /^(docs|tests|public\/bang)\/|^\.github\/|^\.env$|^bun\.lock$/.test(f)));
});
