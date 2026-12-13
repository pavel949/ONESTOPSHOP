import type { Express } from 'express';
import { FieldPath } from 'firebase-admin/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isLedgerAdmin,
  ledgerDb,
  requireUser,
} from './ledger';
import { clientIp, createRateLimiter } from './security';

// Only the two server-managed histories have no read path in the browser SDK.
// Never ship payment proofs, locks, private payout details or the full ledger.
const visible = {
  directOrders: [
    'title',
    'amountUsd',
    'createdAt',
    'date',
    'endDate',
    'supplierId',
    'status',
    'listingId',
    'unitId',
    'destinationId',
    'deliveryAddress',
    'notes',
    'depositUsd',
    'depositReturnedAt',
  ],
  slotReservations: [
    'title',
    'createdAt',
    'date',
    'hour',
    'zone',
    'status',
    'ownerId',
    'resourceName',
    'listingId',
    'enquiryId',
    'orderId',
    'quantity',
    'destinationId',
    'address',
  ],
};
export function registerOwnerCrm(app: Express) {
  app.post(
    '/api/owner/history',
    createRateLimiter({ windowMs: 60000, max: () => 120, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const user = await requireUser(req);
        if (!user) return res.sendStatus(401);
        if (
          user.email !== BOOTSTRAPPED_ADMIN_EMAIL ||
          !(await isLedgerAdmin(user))
        )
          return res.sendStatus(403);
        const { source, uid, cursor } = req.body ?? {};
        const valid = (id: unknown) =>
          typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
        if (
          !valid(uid) ||
          !(source === 'directOrders' || source === 'slotReservations') ||
          (cursor !== undefined && !valid(cursor))
        )
          return res.sendStatus(400);
        const q = db
          .collection(source)
          .where('buyerId', '==', uid)
          .orderBy(FieldPath.documentId())
          .select(...visible[source as keyof typeof visible])
          .limit(31);
        const snapshot = await (cursor ? q.startAfter(cursor) : q).get();
        return res.json({
          rows: snapshot.docs
            .slice(0, 30)
            .map((d) => ({
              ...d.data(),
              id: d.id,
              createdAt:
                d.get('createdAt')?.toMillis?.() ?? d.get('createdAt') ?? null,
            })),
          cursor: snapshot.size > 30 ? snapshot.docs[29].id : null,
        });
      } catch {
        return res.sendStatus(503);
      }
    },
  );
}
