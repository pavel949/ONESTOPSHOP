import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { reviewRevision } from '../src/domain/partnerQueue';
import type { PartnerAccount } from '../src/types';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';
import { clientIp, createRateLimiter } from './security';

type Actor = { uid: string; email?: string };

export async function partnerStatus(
  db: Firestore,
  actor: Actor,
  input: Record<string, unknown>,
) {
  const { action, partnerId, reason, expectedRevision } = input;
  if (typeof partnerId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(partnerId))
    return { status: 400 };
  const account = db.collection('partnerAccounts').doc(partnerId);
  const history = account.collection('statusHistory');
  return db.runTransaction(async transaction => {
    if (!(await isLedgerAdmin(actor, transaction))) return { status: 403 };
    const row = (await transaction.get(account)).data() as PartnerAccount | undefined;
    if (!row || row.id !== partnerId) return { status: 404 };
    if (action === 'history') {
      const entries = await transaction.get(history.orderBy('at', 'desc').limit(20));
      return {
        status: 200,
        entries: entries.docs.map(snap => ({
          id: snap.id,
          at: snap.get('at').toDate().toISOString(),
          actor: snap.get('actor'),
          status: snap.get('status'),
          reason: snap.get('reason'),
        })),
      };
    }
    if (
      (action !== 'suspend' && action !== 'reactivate') ||
      typeof reason !== 'string' || !reason.trim() || reason.length > 1000 ||
      typeof expectedRevision !== 'string'
    ) return { status: 400 };
    if (
      row.status !== (action === 'suspend' ? 'approved' : 'suspended') ||
      reviewRevision(row) !== expectedRevision
    ) return { status: 409 };

    // Change only the agreement. Existing reservations, billing, access to
    // history and other agreements for the same supplier remain intact.
    const status = action === 'suspend' ? 'suspended' : 'approved';
    const at = FieldValue.serverTimestamp();
    transaction.update(account, { status, updatedAt: at });
    transaction.create(history.doc(), {
      at, actor: actor.uid, from: row.status, status, reason: reason.trim(),
      partnerId, destinationId: row.destinationId, userId: row.userId, track: row.track,
    });
    return { status: 200 };
  });
}

export function registerPartnerStatus(app: Express) {
  app.post(
    '/api/admin/partner-status',
    createRateLimiter({ windowMs: 60000, max: () => 40, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const actor = await requireUser(req);
        if (!actor) return res.sendStatus(401);
        const result = await partnerStatus(db, actor, req.body ?? {});
        return res.status(result.status).json(result);
      } catch {
        return res.sendStatus(503);
      }
    },
  );
}
