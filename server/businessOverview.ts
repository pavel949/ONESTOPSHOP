import {ownerOrders} from './ownerOrders';
import { registerCashCheck } from './cashCheck';
import type { Express } from 'express';
import {
  isLedgerAdmin,
  ledgerDb,
  requireUser,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from './ledger';
import { checkedCosts } from './businessCosts';
import { readBooks } from './businessReport';
import { clientIp, createRateLimiter } from './security';
export function registerBusinessOverview(app: Express) {
  registerCashCheck(app);
  app.get(
    '/api/owner/results',
    createRateLimiter({ windowMs: 60000, max: () => 12, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store, private');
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
        const destination = req.query.destination;
        if (
          typeof destination !== 'string' ||
          !/^[-a-zA-Z0-9_]{1,128}$/.test(destination)
        )
          return res.sendStatus(400);
        const [{report,orders}, costs, contracts] = await db.runTransaction(
          (tx) =>
            Promise.all([
              readBooks(db, destination, tx).then(async report=>({report,orders:await ownerOrders(db,tx,report)})),
              checkedCosts(db, tx, destination),
              tx.get(
                db
                  .collection('businessContracts')
                  .where('destinationId', '==', destination)
                  .select(
                    'assetId',
                    'assetSource',
                    'counterparty',
                    'title',
                    'reference',
                    'start',
                    'end',
                    'mode',
                    'state',
                    'ownerId',
                    'revision',
                    'rateBps',
                  )
                  .limit(5001),
              ),
            ]),
          { readOnly: true },
        );
        if (contracts.size > 5000) return res.sendStatus(413);
        if (!(await isLedgerAdmin(user))) return res.sendStatus(403);
        return res.json({
          report, orders,
          costs: costs.map(
            ({
              id,
              date,
              allocations,
              paidDate,
              amountCents,
              category,
              source,
              refId,
              state,
            }) => ({
              id,
              date,
              allocations,
              paidDate,
              amountCents,
              category,
              source,
              refId,
              state,
            }),
          ),
          contracts: contracts.docs
            .filter((d) => d.get('state') === 'active')
            .map((d) => ({ ...d.data(), id: d.id })),
        });
      } catch {
        return res.sendStatus(503);
      }
    },
  );
}
