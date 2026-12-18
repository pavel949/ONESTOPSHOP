import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import type { NextFunction, Request, Response } from 'express';

const MIN_BYTES = 1024;
// Binary payloads (media, fonts, archives) are already compressed by their own encoders.
const SKIP = /^(image\/|video\/|audio\/|font\/|application\/(zip|gzip|pdf|x-font|x-7z))|octet-stream/i;

/** Compresses HTML, JSON, XML and text responses when the client accepts gzip or Brotli. Hashed JS/CSS are
 * precompressed on disk and already carry Content-Encoding, so they pass through untouched. */
export function compressText() {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'HEAD') return next();
    const accept = String(req.headers['accept-encoding'] || '');
    const br = /\bbr\b/.test(accept), gz = /\bgzip\b/.test(accept);
    if (!br && !gz) return next();
    const send = res.send.bind(res);
    res.send = ((body?: unknown) => {
      res.send = send as Response['send'];
      try {
        if ((typeof body === 'string' || Buffer.isBuffer(body)) && !res.getHeader('Content-Encoding')) {
          const type = String(res.getHeader('Content-Type') || '');
          const buf = Buffer.isBuffer(body) ? body : Buffer.from(body as string);
          if (buf.length >= MIN_BYTES && !SKIP.test(type)) {
            const out = br
              ? brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } })
              : gzipSync(buf, { level: 6 });
            res.setHeader('Content-Encoding', br ? 'br' : 'gzip');
            const vary = String(res.getHeader('Vary') || '');
            if (!/accept-encoding/i.test(vary)) res.setHeader('Vary', vary ? `${vary}, Accept-Encoding` : 'Accept-Encoding');
            res.removeHeader('Content-Length');
            return send(out);
          }
        }
      } catch { /* never fail a response because compression failed */ }
      return send(body as never);
    }) as Response['send'];
    next();
  };
}
