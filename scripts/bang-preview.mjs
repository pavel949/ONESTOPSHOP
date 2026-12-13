// Run locally. This file includes supplier images for internal review.
import { build } from 'vite';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import tailwind from '@tailwindcss/vite';
const output = process.argv[2];
if (!output?.endsWith('.html'))
  throw new Error('Specify an output .html file outside public/');
const bundle = await build({
  configFile: false,
  publicDir: false,
  plugins: [tailwind()],
  define: { 'import.meta.env.VITE_BANG_TAO_PREVIEW': JSON.stringify('true') },
  build: {
    write: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/preview/bang.tsx',
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
});
const assets = (Array.isArray(bundle) ? bundle[0] : bundle).output;
const css = assets.find((a) => a.fileName.endsWith('.css')).source;
const images = Object.fromEntries(
  readdirSync('bang', { recursive: true })
    .filter((name) => name.endsWith('.webp'))
    .map((name) => [
      '/bang/' + name,
      'data:image/webp;base64,' + readFileSync('bang/' + name, 'base64'),
    ]),
);
const js = assets
  .find((a) => a.type === 'chunk')
  .code.replace('__PREVIEW_DATA__', () =>
    JSON.stringify(images).replaceAll('"', '\\"'),
  )
  .replace(/<\/script/gi, '<\\/script');
writeFileSync(
  output,
  `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Bang Tao · One-Stop Abroad</title><style>${css}</style><body><div id="root"></div><script>${js}</script></body></html>`,
);
