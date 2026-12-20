/**
 * Catalogue photos and videos (/bang/**) can live in a public Cloud Storage bucket instead of
 * the repository, so the AI Studio source archive and the Cloud Run image stay small.
 *
 * Paths stay the same everywhere (code, seed JSON, Firestore documents): the server serves a
 * local copy when one exists and otherwise redirects to MEDIA_BASE_URL + the same path.
 * Without MEDIA_BASE_URL nothing changes.
 */
import {existsSync} from 'node:fs';
import path from 'node:path';
import type {Express} from 'express';

export const mediaPathPattern = /^\/bang\/[\w-]+(\/[\w-]+)?\/[\w.-]+\.(webp|jpg|jpeg|png|mp4)$/;

/** Accepts only an https origin with an optional path prefix, no query or fragment. */
export function mediaBase(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw = (env.MEDIA_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) return null;
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

/** Remote address for a media path, or null when the path is not catalogue media. */
export function mediaTarget(base: string | null, requestPath: string): string | null {
  if (!base || !mediaPathPattern.test(requestPath) || requestPath.includes('..')) return null;
  return base + requestPath;
}

/**
 * Registered before the static routes. A local file (dev: public/, prod: dist/) always wins,
 * so the change is safe to deploy before the files leave the repository.
 */
export function registerMediaRedirect(app: Express, localRoot: string, env: NodeJS.ProcessEnv = process.env) {
  const base = mediaBase(env);
  if (!base) return;
  const root = path.resolve(localRoot);
  app.get(mediaPathPattern, (req, res, next) => {
    const local = path.resolve(root, '.' + req.path);
    if (local.startsWith(root + path.sep) && existsSync(local)) return next();
    const target = mediaTarget(base, req.path);
    if (!target) return next();
    res.set('Cache-Control', 'public, max-age=86400');
    res.redirect(301, target);
  });
}
