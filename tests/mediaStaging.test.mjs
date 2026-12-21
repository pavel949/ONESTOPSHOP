import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { approvedMediaPaths, stageApprovedMedia } from '../scripts/media-stage.mjs';

test('approved media manifest accepts selected images, videos and known repository icons only', () => {
  assert.deepEqual(approvedMediaPaths('# checked\nbang/villa/hero.jpg\nbang/villa/pool.mp4\nbang/flowers/style-daisy.svg\n'),
    ['villa/hero.jpg','villa/pool.mp4','flowers/style-daisy.svg']);
  for (const path of ['bang/a/../hero.jpg','bang/.secret/photo.jpg','users/owner/id.jpg','bang/id.pdf',
    'bang/unknown.svg','bang/photo.w480.webp','bang/photo.jpg\nbang/photo.webp','bang/x.mp4\nbang/X.mp4']) {
    assert.throws(() => approvedMediaPaths(path));
  }
});

test('staging uses a clean directory and only the selected regular files', () => {
  const tmp = mkdtempSync(join(tmpdir(),'approved-media-test-'));
  try {
    const src=join(tmp,'source');
    mkdirSync(src);
    writeFileSync(join(src,'hero.jpg'),'approved');
    writeFileSync(join(src,'hidden.jpg'),'not approved');
    symlinkSync(join(src,'hidden.jpg'),join(src,'link.jpg'));
    const out=join(tmp,'stage');
    assert.throws(() => stageApprovedMedia(src,out,'bang/link.jpg'), /symlink/);
    assert.equal(existsSync(out),false);
    assert.equal(stageApprovedMedia(src,out,'bang/hero.jpg'),1);
    assert.equal(readFileSync(join(out,'hero.jpg'),'utf8'),'approved');
    assert.equal(existsSync(join(out,'hidden.jpg')),false);
    assert.throws(() => stageApprovedMedia(src,out,'bang/hero.jpg'), /EEXIST/);
  } finally { rmSync(tmp,{recursive:true,force:true}); }
});
