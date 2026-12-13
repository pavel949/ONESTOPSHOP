import { createHash } from 'node:crypto';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import {
  compareCash,
  validMonth,
  type StatementLine,
} from '../src/domain/statement84';
import { readBooks, type Movement } from './businessReport';
import { checkedCosts } from './businessCosts';
import {
  ledgerDb,
  isLedgerAdmin,
  requireUser,
  BOOTSTRAPPED_ADMIN_EMAIL,
} from './ledger';
import { clientIp, createRateLimiter } from './security';
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
export async function cashCheck(
  db: Firestore,
  actor: { uid: string; email?: string },
  destination: string,
  month: string,
  statement: StatementLine[],
  confirm?: string,
) {
  if (
    typeof destination !== 'string' ||
    !/^[-\w]{1,128}$/.test(destination) ||
    !validMonth(month)
  )
    throw Error('input');
  return db.runTransaction(async (tx) => {
    if (
      actor.email !== BOOTSTRAPPED_ADMIN_EMAIL ||
      !(await isLedgerAdmin(actor, tx))
    )
      throw Error('access');
    const ref = db.doc(
      'businessOperations/' + destination + '/cashChecks/' + month,
    );
    const entries: Movement[] = [];
    const books = await readBooks(db, destination, tx, entries);
    const costs = await checkedCosts(db, tx, destination);
    for (const c of costs)
      if (c.state === 'paid')
        entries.push({
          category: 'cost',
          hash: hash(c.paymentRef!.replace(/ /g, '')),
          document: c.id,
          day: c.paidDate!,
          amount: -c.amountCents,
        });
    const result = compareCash(entries, statement, month);
    const previous = (await tx.get(ref)).data();
    const audit = entries
      .filter((x) => x.day.startsWith(month))
      .map((x) => JSON.stringify(x))
      .sort();
    const digest = hash(
      JSON.stringify([
        destination,
        month,
        audit,
        statement.map((x) => [x.hash, x.day, x.amount]).sort(),
      ]),
    );
    const review = books.rows
      .filter((x) => x.review)
      .map((x) => x.source + '/' + x.id);
    const ready =
      !!result.matched &&
      !result.differences.length &&
      !review.length &&
      !books.unassignedCount &&
      month < new Date().toISOString().slice(0, 7);
    let version = previous?.version || 0;
    if (confirm !== undefined) {
      if (!ready || digest !== confirm) throw Error('stale');
      if (previous?.digest !== digest) {
        version++;
        const record = {
          digest,
          by: actor.uid,
          version,
          at: FieldValue.serverTimestamp(),
          credits: result.credits,
          debits: result.debits,
          matched: result.matched,
          currency: 'USD',
        };
        tx.create(ref.collection('versions').doc(String(version)), record);
        tx.set(ref, record);
      }
    }
    return {
      ...result,
      review,
      unassigned: books.unassignedCount,
      digest,
      ready,
      version,
      recorded: ready && (confirm === digest || previous?.digest === digest),
    };
  });
}
export function registerCashCheck(app: Express) {
  app.post(
    '/api/owner/cash-check',
    createRateLimiter({ windowMs: 60000, max: () => 10, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const user = await requireUser(req);
        if (!user) return res.sendStatus(401);
        const { destination, month, statement, confirm } = req.body || {};
        const result = await cashCheck(
          db,
          user,
          destination,
          month,
          statement,
          confirm,
        );
        if (!(await isLedgerAdmin(user))) return res.sendStatus(403);
        return res.json(result);
      } catch (e) {
        const message = (e as Error).message;
        return res.sendStatus(
          message === 'access'
            ? 403
            : message === 'input'
              ? 400
              : message === 'stale'
                ? 409
                : 503,
        );
      }
    },
  );
}
