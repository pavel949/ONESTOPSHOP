// Media lives outside the code bundle. Source keeps stable root-relative paths
// ("/bang/homes/x.webp"); a build with a configured origin rewrites those
// literals to the media origin, and the server permanently redirects any
// remaining relative request (stored Firestore paths, emails, old links).
// Without an origin everything is served locally, exactly as before.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

export const MEDIA_PREFIXES = ['bang'] as const;
const LITERAL = new RegExp(`(["'\`])/(${MEDIA_PREFIXES.join('|')})/`, 'g');

export function parseMediaOrigin(value: unknown): string | undefined {
  // 'local' keeps files on this server; build and runtime read the same variable.
  if (typeof value !== 'string' || !value.trim() || value.trim() === 'local') return undefined;
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password)
    throw Error('MEDIA_ORIGIN must be a plain https URL');
  return url.href.replace(/\/+$/, '');
}

// Precedence: environment, then the committed media.json written by the AI Studio export.
// MEDIA_ORIGIN=local ignores media.json: browser tests run without internet and need the files in dist.
export function mediaOrigin(root = process.cwd(), env = process.env): string | undefined {
  if (env.MEDIA_ORIGIN?.trim() === 'local') return undefined;
  const fromEnv = parseMediaOrigin(env.MEDIA_ORIGIN);
  if (fromEnv) return fromEnv;
  const file = path.join(root, 'media.json');
  return existsSync(file) ? parseMediaOrigin(JSON.parse(readFileSync(file, 'utf8')).origin) : undefined;
}

export function rewriteMedia(code: string, origin: string): string {
  return code.replace(LITERAL, (_m, quote: string, prefix: string) => `${quote}${origin}/${prefix}/`);
}

export function mediaOriginPlugin(origin = mediaOrigin()): Plugin {
  return {
    name: 'media-origin',
    enforce: 'pre',
    // Media sync (scripts/media-variants.mjs) uploads w480/w960 copies next to every photo,
    // so a build with an origin can offer them through srcset (src/utils/responsiveImage.ts).
    config: () => ({ define: { __MEDIA_VARIANTS__: JSON.stringify(Boolean(origin)) } }),
    transform(code, id) {
      if (!origin || id.includes('/node_modules/') || !/\.(tsx?|jsx?|json)$/.test(id.split('?')[0])) return null;
      const next = rewriteMedia(code, origin);
      return next === code ? null : { code: next, map: null };
    },
  };
}
