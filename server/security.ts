import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Headers that are safe for every deployment, including the AI Studio preview iframe. */
export function securityHeaders(): RequestHandler {
  const production = process.env.NODE_ENV === 'production';
  return (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(self), geolocation=(self)');
    res.removeHeader('X-Powered-By');
    if (production) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    next();
  };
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
