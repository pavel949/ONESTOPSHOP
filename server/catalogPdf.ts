import express, { type Express } from 'express';
import { execFile } from 'node:child_process';
import { maxCatalog } from '../src/domain/catalogIntake';
import { isLedgerAdmin, requireUser } from './ledger';
import { createRateLimiter, clientIp } from './security';

export function extractCatalogPdf(bytes: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    if (
      !Buffer.isBuffer(bytes) ||
      bytes.length > 2097152 ||
      bytes.subarray(0, 5).toString() !== '%PDF-'
    )
      return reject(Error('invalid'));
    // Never invoke a shell, persist uploads or inherit service credentials.
    const child = execFile(
      '/usr/bin/prlimit',
      [
        '--as=268435456',
        '--cpu=5',
        '--',
        '/usr/bin/pdftotext',
        '-enc',
        'UTF-8',
        '-',
        '-',
      ],
      {
        env: { LANG: 'C.UTF-8' },
        timeout: 7000,
        killSignal: 'SIGKILL',
        maxBuffer: maxCatalog * 4,
      },
      (err, stdout) => {
        if (err)
          return reject(
            Error(
              ['ENOENT', 126, 127].includes(err.code ?? '')
                ? 'unavailable'
                : 'invalid',
            ),
          );
        const pages = stdout
          .trim()
          .split('\f')
          .map((p) => p.trim());
        const text = pages.join('\n\n');
        if (pages.some((p) => !p) || text.length > maxCatalog)
          return reject(Error('invalid'));
        resolve(text);
      },
    );
    child.stdin?.on('error', () => reject(Error('invalid')));
    child.stdin?.end(bytes);
  });
}
export function registerCatalogPdf(app: Express) {
  app.post(
    '/api/import/catalog-pdf',
    createRateLimiter({ windowMs: 60000, max: () => 6, key: clientIp }),
    async (req, res, next) => {
      res.set('Cache-Control', 'no-store, private');
      try {
        const actor = await requireUser(req);
        if (!actor) return res.sendStatus(401);
        if (!(await isLedgerAdmin(actor))) return res.sendStatus(403);
        if (!req.is('application/pdf')) return res.sendStatus(415);
        next();
      } catch {
        return res.sendStatus(503);
      }
    },
    express.raw({ type: 'application/pdf', limit: '2mb', inflate: false }),
    async (req, res) => {
      try {
        return res.json({ text: await extractCatalogPdf(req.body) });
      } catch (e) {
        return res.sendStatus(
          (e as Error).message === 'unavailable' ? 503 : 422,
        );
      }
    },
  );
}
