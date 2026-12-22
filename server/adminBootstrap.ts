import type { Express } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { BOOTSTRAPPED_ADMIN_EMAIL, ledgerDb, requireUser } from './ledger';
import { clientIp, createRateLimiter } from './security';

/**
 * Creates the platform owner's `admins/{uid}` record once, on the server.
 * Only a signed-in account whose Google email is verified and equals the owner email in the
 * server code qualifies. The browser cannot name the uid or the email. A record that already
 * exists is never changed, so an owner record switched off by hand stays off.
 */
export async function bootstrapOwner(user: { uid: string; email?: string } | null) {
  const db = ledgerDb();
  if (!db) return 503;
  if (!user || user.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) return 403;
  const ref = db.collection('admins').doc(user.uid);
  return db.runTransaction(async (tx) => {
    const current = await tx.get(ref);
    if (current.exists) return current.get('active') === false ? 409 : 200;
    tx.create(ref, { uid: user.uid, email: BOOTSTRAPPED_ADMIN_EMAIL, createdAt: FieldValue.serverTimestamp(), active: true });
    return 201;
  });
}

export function registerAdminBootstrap(app: Express) {
  const path = '/api/admin/bootstrap-owner';
  app.use(path, createRateLimiter({ windowMs: 60000, max: () => 10, key: clientIp }));
  app.post(path, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const status = await bootstrapOwner(await requireUser(req));
      res.status(status).json({ admin: status === 200 || status === 201 });
    } catch {
      res.status(503).json({ admin: false });
    }
  });
}
