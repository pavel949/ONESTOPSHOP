import type { Express } from 'express';
import { getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isLedgerAdmin,
  ledgerDb,
  requireUser,
} from './ledger';
import { clientIp, createRateLimiter } from './security';

const valid = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);

export function registerBusinessStaff(app: Express) {
  app.post(
    '/api/owner/team',
    createRateLimiter({ windowMs: 60000, max: () => 40, key: clientIp }),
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
        const {
          action,
          destination,
          email,
          days,
          uid,
          version,
          role = 'operator',
        } = req.body ?? {};
        if (
          !valid(destination) ||
          ![
            'operator',
            'accountant',
            'sales',
            'dispatcher',
            'sales_dispatcher',
          ].includes(role)
        )
          return res.sendStatus(400);
        if (action === 'list') {
          const rows = await db
            .collection('businessStaff')
            .where('destinationId', '==', destination)
            .limit(501)
            .get();
          if (rows.size > 500) return res.sendStatus(409);
          return res.json({
            rows: rows.docs.map((d) => ({
              uid: d.id,
              role: d.get('role'),
              email: d.get('email'),
              version: d.get('version'),
              expires: d.get('expiresAt').toMillis(),
              active: d.get('active'),
            })),
          });
        }
        const grant = action === 'grant';
        if (
          grant
            ? typeof email !== 'string' ||
              email.length > 254 ||
              ![7, 30, 90].includes(days)
            : action !== 'revoke' ||
              !valid(uid) ||
              !Number.isSafeInteger(version)
        )
          return res.sendStatus(400);
        const employee = grant
          ? await getAuth(getApp('ledger'))
              .getUserByEmail(email.trim())
              .catch(() => null)
          : null;
        if (
          grant &&
          (!employee?.emailVerified ||
            employee.disabled ||
            !employee.email ||
            employee.uid === user.uid ||
            !valid(employee.uid) ||
            (await isLedgerAdmin(employee)))
        )
          return res.sendStatus(422);
        const target = grant ? employee!.uid : uid;
        const ref = db.collection('businessStaff').doc(target);
        const audit = db.collection('businessStaffHistory').doc();
        const ok = await db.runTransaction(async (tx) => {
          if (!(await isLedgerAdmin(user, tx))) return false;
          const old = await tx.get(ref);
          if (
            !grant &&
            (!old.exists ||
              old.get('destinationId') !== destination ||
              !old.get('active') ||
              old.get('version') !== version)
          )
            return false;
          if (
            grant &&
            old.exists &&
            old.get('active') &&
            old.get('expiresAt').toMillis() > Date.now()
          )
            return false;
          const updated = {
            role: grant ? role : old.get('role'),
            uid: target,
            email: employee?.email ?? old.get('email'),
            destinationId: destination,
            active: grant,
            expiresAt: Timestamp.fromMillis(
              Date.now() + (grant ? days * 86400000 : 0),
            ),
            updatedAt: FieldValue.serverTimestamp(),
            updatedBy: user.uid,
            version: (old.data()?.version ?? 0) + 1,
          };
          tx.set(ref, updated);
          tx.create(audit, { ...updated, action });
          return true;
        });
        return res.sendStatus(ok ? 200 : 409);
      } catch {
        return res.sendStatus(503);
      }
    },
  );
}
