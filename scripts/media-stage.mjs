import { copyFileSync, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const part = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const asset = /\.(?:jpe?g|webp|png|mp4|webm)$/i;
const repoIcon = /^flowers\/style-(?:crimson|daisy|garden|ivory|lace|lemon|lilac|orchid|spring|sunset)\.svg$/;
const reservedVariant = /\.w(?:480|960)\.webp$/i;

export function approvedMediaPaths(raw) {
  const entries = raw.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  if (!entries.length) throw Error('No approved media paths');
  const files = new Set();
  const variantStems = new Set();
  for (const entry of entries) {
    if (!entry.startsWith('bang/')) throw Error('A path must start with bang/');
    const path = entry.slice(5);
    if (!path.split('/').every(p => part.test(p)) || (!asset.test(path) && !repoIcon.test(path)) ||
        reservedVariant.test(path) || files.has(path.toLowerCase())) throw Error('Unsupported or duplicated media path');
    if (/\.(?:jpe?g|webp)$/i.test(path)) {
      const stem = path.replace(/\.[^.]+$/, '').toLowerCase();
      if (variantStems.has(stem)) throw Error('Two images would write the same resized variants');
      variantStems.add(stem);
    }
    files.add(path.toLowerCase());
  }
  return entries.map(entry => entry.slice(5));
}

export function stageApprovedMedia(source, target, manifest) {
  const root = realpathSync(source);
  const output = resolve(target);
  const files = approvedMediaPaths(manifest).map(path => {
    const file = join(root, path);
    const actual = realpathSync(file);
    const rel = relative(root, actual);
    if (isAbsolute(rel) || rel.startsWith('..' + sep) || actual !== file || !lstatSync(file).isFile()) {
      throw Error('Expected a regular file under the root, not a symlink');
    }
    return [file, join(output, path)];
  });
  // Use a new directory, never mix old and reviewed batches.
  mkdirSync(output);
  for (const [file, to] of files) {
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(file, to);
  }
  return files.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [manifest, target] = process.argv.slice(2);
  if (!manifest || !target) throw Error('Usage: node scripts/media-stage.mjs APPROVED_MANIFEST NEW_STAGE');
  console.log('Staged ' + stageApprovedMedia('public/bang', target, readFileSync(manifest, 'utf8')) + ' approved files.');
}
