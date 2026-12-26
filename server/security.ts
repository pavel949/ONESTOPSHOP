import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Pages that may frame the app. X-Frame-Options cannot express an allowlist, so it is not sent:
 * AI Studio shows the app inside its own iframe, and DENY/SAMEORIGIN would blank that preview.
 * CSP frame-ancestors (honoured by all current browsers) blocks every other site instead.
 * Override with CSP_FRAME_ANCESTORS (space separated sources) if the preview origin changes.
 */
export const DEFAULT_FRAME_ANCESTORS = [
  "'self'",
  'https://aistudio.google.com',
  'https://makersuite.google.com',
  'https://ai.studio',
  'https://*.ai.studio',
  'https://*.usercontent.goog',
  'https://*.corp.google.com',
];

const SOURCE = /^(?:'self'|'none'|\*|https:\/\/(?:\*\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d{1,5})?)$/;

export function frameAncestors(raw = process.env.CSP_FRAME_ANCESTORS): string[] {
  const sources = (raw || '').trim().split(/\s+/).filter(Boolean);
  return sources.length && sources.every(s => SOURCE.test(s)) ? sources : DEFAULT_FRAME_ANCESTORS;
}

/** Enforced in production. Only directives that cannot break a page the app renders. */
export function enforcedPolicy(ancestors = frameAncestors()): string {
  return ["base-uri 'self'", "object-src 'none'", `frame-ancestors ${ancestors.join(' ')}`].join('; ');
}

/**
 * Full allowlist, sent as Report-Only: violations show in the browser console and block nothing.
 * Built from what the client really loads (grep src/ and dist/assets):
 * - Firebase Auth/Firestore/Storage REST + Drive API: *.googleapis.com; popup helper iframe on
 *   the authDomain (*.firebaseapp.com / *.web.app) and gapi from apis.google.com.
 * - Google Maps JS (@vis.gl/react-google-maps): maps.googleapis.com scripts, maps.gstatic.com tiles.
 * - Google Fonts stylesheet injected by src/main.tsx.
 * - Open-Meteo forecast in StockTools.
 * - Video embeds: YouTube, youtube-nocookie, Vimeo.
 * - Listing photos and videos are partner-supplied URLs on arbitrary hosts, hence https: for img/media.
 * - Tailwind/motion set inline styles, so style-src needs 'unsafe-inline'. No inline executable
 *   scripts exist (JSON-LD blocks are data and are not subject to script-src).
 * Stripe is a redirect to checkout.stripe.com (no Stripe.js), so it needs no CSP entry.
 */
export function reportOnlyPolicy(ancestors = frameAncestors()): string {
  return [
    "default-src 'self'",
    "script-src 'self' https://apis.google.com https://maps.googleapis.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https://*.googleapis.com https://maps.gstatic.com https://api.open-meteo.com",
    "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `frame-ancestors ${ancestors.join(' ')}`,
  ].join('; ');
}

/** Headers that are safe for every deployment, including the AI Studio preview iframe. */
export function securityHeaders(): RequestHandler {
  const production = process.env.NODE_ENV === 'production';
  const ancestors = frameAncestors();
  const enforced = enforcedPolicy(ancestors);
  const reportOnly = reportOnlyPolicy(ancestors);
  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(self), geolocation=(self)');
    res.removeHeader('X-Powered-By');
    if (production) {
      res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
      // The Vite dev server injects inline scripts, so CSP is production only.
      res.setHeader('Content-Security-Policy', enforced);
      res.setHeader('Content-Security-Policy-Report-Only', reportOnly);
    }
    next();
  };
}

/**
 * Coarse per-IP backstop for every /api route. Expensive routes keep their own, tighter limits.
 * API_RATE_LIMIT_PER_MIN adjusts it; the default leaves ample room for busy admin screens.
 */
export function apiBackstopLimiter(): RequestHandler {
  const configured = Number(process.env.API_RATE_LIMIT_PER_MIN);
  const max = Number.isSafeInteger(configured) && configured > 0 ? configured : 600;
  return createRateLimiter({
    windowMs: 60_000,
    max: () => max,
    key: req => 'api:' + clientIp(req),
  });
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window limiter held in process memory. It is a cost and abuse brake, not an accounting
 * system: with several instances each keeps its own counters, which only loosens the limit.
 */
export function createRateLimiter(options: {
  windowMs: number;
  max: (req: Request) => number;
  key: (req: Request) => string;
  message?: string;
}): RequestHandler {
  const buckets = new Map<string, Bucket>();
  const prune = setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }, Math.max(30_000, options.windowMs));
  prune.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = options.key(req);
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    const max = options.max(req);
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - bucket.count)));
    if (bucket.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((bucket.resetAt - now) / 1000)));
      return res.status(429).json({ error: options.message || 'Too many requests. Please try again later.' });
    }
    next();
  };
}

export function clientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}
