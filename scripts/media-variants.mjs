#!/usr/bin/env node
// Stage public/bang for the media origin: every original plus name.w480.webp and name.w960.webp
// copies (never upscaled), which src/utils/responsiveImage.ts offers through srcset.
// Usage: node scripts/media-variants.mjs [src=public/bang] [out=.media-out/bang]
// Needs sharp: scripts/media-sync.sh installs it without touching package.json.
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const [src = 'public/bang', out = '.media-out/bang'] = process.argv.slice(2);
const WIDTHS = [480, 960];
const { default: sharp } = await import('sharp').catch(() => {
  console.error('sharp is missing: run "npm install --no-save sharp" first');
  process.exit(1);
});

const fresh = (target, source) => {
  try { return statSync(target).mtimeMs >= statSync(source).mtimeMs; } catch { return false; }
};
const walk = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

let made = 0, copied = 0;
for (const file of walk(src)) {
  if (/\.(md|json)$/.test(file)) continue;
  const target = join(out, relative(src, file));
  mkdirSync(dirname(target), { recursive: true });
  if (!fresh(target, file)) { copyFileSync(file, target); copied++; }
  if (!/\.(webp|jpe?g)$/i.test(file) || /\.w\d+\.webp$/.test(file)) continue;
  const stem = target.replace(/\.(webp|jpe?g)$/i, '');
  for (const width of WIDTHS) {
    const variant = `${stem}.w${width}.webp`;
    if (fresh(variant, file)) continue;
    await sharp(file).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 74, effort: 5 }).toFile(variant);
    made++;
  }
}
console.log(`Staged ${out}: ${copied} originals copied, ${made} variants written`);
