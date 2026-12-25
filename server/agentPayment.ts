import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import {
  requireUser,
  ledgerDb,
  isPlatformOwner,
} from './ledger';
import { createRateLimiter, clientIp } from './security';
import { readBooks } from './businessReport';
import { fingerprint, hash87 } from './agentBooks';
import { paymentReference } from '../src/domain/paymentReference';
type Actor = { uid: string; email?: string };
// The SDK retries INVALID_ARGUMENT only when its message says "transaction has
// expired". Under contention the backend can instead close an existing
// transaction with the exact error observed in CI #583. Restart the whole
// idempotent payment transaction (including all reads), never an individual
// write. Deterministic payment and marker IDs make a replay after commit safe.
export async function retryClosedAgentPayment<T>(write: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await write();
    } catch (error) {
      const { code, message } = (error ?? {}) as { code?: number; message?: string };
      const closed =
        code === 3 &&
        /^(?:3 INVALID_ARGUMENT: )?Transaction is invalid or closed\.?$/i.test(message ?? '');
      if (!closed || attempt >= 2) throw error;
      await new Promise(resolve => setTimeout(resolve, 50 * 2 ** attempt + Math.random() * 50));
    }
  }
}
export async function agentPayment(db: Firestore, actor: Actor, body: any) {
  const {
    destination,
    keys,
    partner,
    kind,
    reference,
    day,
    amount,
    currency,
    confirm,
    attest,
  } = body ?? {};
  const ref = paymentReference(reference);
  if (
    !/^[-\w]{1,128}$/.test(destination) ||
    typeof destination !== 'string' ||
    typeof partner !== 'string' ||
    !/^[-\w]{1,128}$/.test(partner) ||
    !['agent', 'operator'].includes(kind) ||
    !ref ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    currency !== 'USD' ||
    !Array.isArray(keys) ||
    keys.length < 1 ||
    keys.length > 50 ||
    new Set(keys).size !== keys.length ||
    keys.some((k) => typeof k !== 'string' || !/^[-\w]{1,180}$/.test(k)) ||
    typeof day !== 'string' ||
    !/^20\d\d-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day ||
    day > new Date().toISOString().slice(0, 10)
  )
    throw Error('input');
  const id = hash87(ref.replace(/ /g, ''));
  const root = db.doc('businessOperations/' + destination);
  const payment = root.collection('agentPayments').doc(id);
  const marker = db.doc('auditLog/offline_' + id);
  return retryClosedAgentPayment(() => db.runTransaction(async (tx) => {
    if (
      !(await isPlatformOwner(actor, tx)) ||
      actor.uid === partner
    )
      throw Error('access');
    const [proof, used, closed] = await tx.getAll(
      payment,
      marker,
      root.collection('cashChecks').doc(day.slice(0, 7)),
    );
    const books = await readBooks(db, destination, tx);
    const groups = books.agents!;
    if (groups.errors.length) throw Error('conflict');
    const index = new Map(groups.shares.map((r) => [r.key, r]));
    const rows = keys
      .slice()
      .sort()
      .map((k: string) => {
        const r = index.get(k);
        if (
          !r ||
          r.partner !== partner ||
          r.kind !== kind ||
          r.date > day ||
          r.blocked ||
          (r.paid && r.batch !== id)
        )
          throw Error('conflict');
        return r;
      });
    if (
      rows.reduce((s: number, r: { amount: number }) => s + r.amount, 0) !==
      amount
    )
      throw Error('conflict');
    const digest = fingerprint(rows);
    const token = hash87(
      JSON.stringify([destination, id, digest, day, amount]),
    );
    if (proof.exists) {
      if (proof.get('digest') !== digest || proof.get('day') !== day)
        throw Error('conflict');
      return { recorded: true, duplicate: true };
    }
    if (used.exists || closed.exists) throw Error('conflict');
    if (confirm === undefined) return { recorded: false, token };
    if (confirm !== token || attest !== true) throw Error('conflict');
    const at = FieldValue.serverTimestamp();
    const data = {
      destination,
      by: actor.uid,
      at,
      day,
      amount,
      currency,
      digest,
    };
    tx.create(marker, { ...data, action: 'agent_payment' });
    tx.create(payment, {
      ...data,
      reference: ref,
      partner,
      kind,
      keys: keys.slice().sort(),
      attest: true,
    });
    for (const key of keys)
      tx.update(root.collection('channels').doc(key), { agentPayment: id });
    return { recorded: true, duplicate: false };
  }));
}
export function registerAgentPayment(app: Express) {
  app.post(
    '/api/owner/agent-payment',
    createRateLimiter({ windowMs: 60000, max: () => 20, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store, private');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const actor = await requireUser(req);
        if (!actor) return res.sendStatus(401);
        return res.json(await agentPayment(db, actor, req.body));
      } catch (error) {
        const code = (error as Error).message;
        return res.sendStatus(
          code === 'input'
            ? 400
            : code === 'access'
              ? 403
              : code === 'conflict'
                ? 409
                : 503,
        );
      }
    },
  );
}
