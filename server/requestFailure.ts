import type { ErrorRequestHandler } from 'express';

// Parser errors can contain the complete body. Never relay their message or stack.
export const requestFailure: ErrorRequestHandler = (err, _req, res, _next) => {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const status = err?.status === 413 ? 413 : err?.status === 400 ? 400 : 500;
  if (status === 500) console.error('Unhandled server request failure');
  res.status(status).set('Cache-Control', 'no-store').json({
    error: status === 413 ? 'Request too large' : status === 400 ? 'Invalid request' : 'Request failed',
  });
};
