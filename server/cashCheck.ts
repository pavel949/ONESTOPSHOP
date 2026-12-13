import {registerAgentPayment} from './agentPayment87';
import { createHash } from 'node:crypto';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import {
  compareCash,
  validMonth,
  type StatementLine,
} from '../src/domain/statement84';
import { monthBooks, statementBalance } from '../src/domain/monthBooks86';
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
  balances?: unknown,
  revision?: number,
  reason?: string,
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
    const period = monthBooks(month, books, entries, costs);
    const adjacent = (delta: number) => {
      const d = new Date(month + '-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth() + delta);
      return ref.parent.doc(d.toISOString().slice(0, 7));
    };
    const [before, after, expenses] = await tx.getAll(
      adjacent(-1),
      adjacent(1),
      db.doc('businessOperations/' + destination + '/expenseMonths/' + month),
    );
    const prior = before.data()?.balance?.closing,
      next = after.data()?.balance?.opening;
    const balance =
      balances === undefined
        ? null
        : statementBalance(result.net, balances, prior, next);
    const expenseOpen =
      costs.some((c) => c.date.startsWith(month)) && !expenses.exists;
    const needsBalance = !!previous?.balance && !balance;
    const audit = entries
      .filter((x) => x.day.startsWith(month))
      .map((x) => JSON.stringify(x))
      .sort();
    const digest = hash(
      JSON.stringify([
        destination,
        month,
        audit,
        period.rows,
        balance,
        statement.map((x) => [x.hash, x.day, x.amount]).sort(),
      ]),
    );
    const review = books.rows
      .filter((x) => x.review)
      .map((x) => x.source + '/' + x.id);
    const ready =
      !!result.matched &&
      !period.holds.length &&
      !needsBalance &&
      (!balance || (balance.valid && !expenseOpen)) &&
      !result.differences.length &&
      !review.length &&
      !books.unassignedCount &&
      month < new Date().toISOString().slice(0, 7);
    let version = previous?.version || 0;
    if (confirm !== undefined) {
      if (!ready || digest !== confirm) throw Error('stale');
      if (previous?.digest !== digest) {
        if (
          (revision ?? 0) !== version ||
          (version &&
            (typeof reason !== 'string' ||
              reason.trim().length < 5 ||
              reason.length > 250))
        )
          throw Error('stale');
        version++;
        const record = {
          digest,
          summary: period.summary,
          balance,
          ...(previous
            ? { priorDigest: previous.digest, reason: reason!.trim() }
            : {}),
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
      period,
      balance,
      prior,
      next,
      expenseOpen,
      needsBalance,
      previous: previous
        ? {
            balance: previous.balance ?? null,
            summary: previous.summary ?? null,
          }
        : null,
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
  registerAgentPayment(app);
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
        const {
          destination,
          month,
          statement,
          confirm,
          balances,
          revision,
          reason,
        } = req.body || {};
        const result = await cashCheck(
          db,
          user,
          destination,
          month,
          statement,
          confirm,
          balances,
          revision,
          reason,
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
