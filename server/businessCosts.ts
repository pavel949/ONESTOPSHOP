import { createHash } from 'node:crypto';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ledgerDb, requireUser, isLedgerAdmin } from './ledger';
import { clientIp, createRateLimiter } from './security';
import { paymentReference } from '../src/domain/paymentReference';
import { isDemoDocument } from '../src/data/seedPaths';

const categories = [
  'cleaning',
  'maintenance',
  'utilities',
  'marketing',
  'payroll',
  'supplies',
  'transport',
  'insurance',
  'tax',
  'other',
] as const;
const sources = [
  'general',
  'stays',
  'properties',
  'investmentProperties',
  'charters',
  'catalogOfferings',
  'serviceProviders',
  'bookings',
  'serviceTickets',
  'directOrders',
] as const;
export type Cost = {
  id: string;
  destinationId: string;
  date: string;
  paidDate?: string;
  amountCents: number;
  category: (typeof categories)[number];
  source: (typeof sources)[number];
  refId: string;
  receipt: string;
  memo: string;
  state: 'submitted' | 'approved' | 'paid' | 'void';
  version: number;
  submittedBy: string;
  approvedBy?: string;
  paidBy?: string;
  voidBy?: string;
  reason?: string;
  paymentRef?: string;
  currency: 'USD';
};
const validId = (x: unknown): x is string =>
  typeof x === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
function validDate(v: unknown): v is string {
  if (
    typeof v !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(v) ||
    !Number.isFinite(Date.parse(v))
  )
    return false;
  return (
    new Date(v).toISOString().slice(0, 10) === v &&
    v <= new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
  );
}
const digest = (s: string) =>
  createHash('sha256').update(s.replace(/ /g, '')).digest('hex');
export function usdCents(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^(0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value)
  )
    return 0;
  const [whole, frac = ''] = value.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}
class Reject extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
function check(
  ok: unknown,
  status = 400,
  message = 'Проверьте сумму, дату и реквизиты документа.',
): asserts ok {
  if (!ok) throw new Reject(status, message);
}
const proofPath = (ref: string) => 'auditLog/offline_' + digest(ref);
export async function businessCosts(
  db: Firestore,
  destination: string,
): Promise<Cost[]> {
  check(validId(destination));
  return db.runTransaction(
    async (tx) => {
      const snap = await tx.get(
        db
          .collection('businessCosts')
          .where('destinationId', '==', destination),
      );
      const rows = snap.docs.map((d) => {
        const row = d.data() as Cost;
        check(
          row.id === d.id &&
            row.currency === 'USD' &&
            validDate(row.date) &&
            row.amountCents > 0 &&
            Number.isSafeInteger(row.amountCents) &&
            paymentReference(row.receipt) === row.receipt &&
            digest(row.receipt) === row.id &&
            ['paid', 'approved', 'submitted', 'void'].includes(row.state),
          409,
          'Нужна сверка журнала затрат.',
        );
        return row;
      });
      const paid = rows.filter((r) => r.state === 'paid');
      if (paid.length) {
        const proofs = await tx.getAll(
          ...paid.map((r) => db.doc(proofPath(r.paymentRef!))),
        );
        paid.forEach((r, i) => {
          const p = proofs[i].data();
          check(
            validDate(r.paidDate) &&
              r.paidDate >= r.date &&
              p?.action === 'pay_business_cost' &&
              p.costId === r.id &&
              p.amountCents === r.amountCents &&
              p.by === r.paidBy &&
              p.paidDate === r.paidDate &&
              p.currency === 'USD' &&
              p.reference === r.paymentRef,
            409,
            'Подтверждение расхода требует сверки.',
          );
        });
      }
      return rows.sort(
        (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id),
      );
    },
    { readOnly: true },
  );
}
async function write(
  db: Firestore,
  actor: { uid: string; email?: string },
  b: Record<string, any>,
) {
  const { action, destinationId } = b;
  check(
    validId(destinationId) &&
      ['submit', 'approve', 'pay', 'void'].includes(action),
  );
  const receipt = paymentReference(b.receipt);
  const id = action === 'submit' ? digest(receipt) : b.id;
  check(typeof id === 'string' && /^[a-f0-9]{64}$/.test(id));
  return db.runTransaction(async (tx) => {
    check(await isLedgerAdmin(actor, tx), 403, 'Доступ закрыт.');
    const ref = db.doc('businessCosts/' + id);
    const old = (await tx.get(ref)).data() as Cost | undefined;
    const uid = actor.uid;
    let row: Cost;
    if (action === 'submit') {
      const { source, refId, category, date, memo } = b;
      const amountCents = usdCents(b.amountUsd);
      check(
        categories.includes(category) &&
          sources.includes(source) &&
          validDate(date) &&
          amountCents &&
          receipt &&
          typeof memo === 'string' &&
          memo.trim().length >= 2 &&
          memo.length <= 300,
      );
      check(source === 'general' ? refId === '' : validId(refId));
      check(
        !old,
        409,
        'Документ уже зарегистрирован. Обновите список и проверьте номер.',
      );
      if (source !== 'general') {
        const asset = await tx.get(db.doc(source + '/' + refId));
        check(
          asset.exists &&
            !isDemoDocument(source, refId) &&
            asset.get('destinationId') === destinationId,
          409,
          'Запись не найдена в выбранном регионе.',
        );
      } else
        check(
          (await tx.get(db.doc('destinations/' + destinationId))).exists,
          409,
          'Регион не найден.',
        );
      row = {
        id,
        destinationId,
        amountCents,
        currency: 'USD',
        source,
        refId,
        category,
        date,
        receipt,
        memo: memo.trim(),
        state: 'submitted',
        version: 1,
        submittedBy: uid,
      };
      tx.create(ref, row);
    } else {
      check(
        old && old.destinationId === destinationId,
        404,
        'Расход не найден.',
      );
      check(
        old.version === b.version,
        409,
        'Документ уже изменился. Обновите список.',
      );
      check(
        old.state === 'submitted' || old.state === 'approved',
        409,
        'Документ закрыт.',
      );
      row = { ...old, version: old.version + 1 };
      if (action === 'approve') {
        check(old.state === 'submitted', 409, 'Документ уже согласован.');
        Object.assign(row, { approvedBy: uid, state: 'approved' });
      } else if (action === 'void') {
        check(
          typeof b.reason === 'string' &&
            b.reason.trim().length >= 3 &&
            b.reason.length <= 200,
          400,
          'Укажите причину отмены.',
        );
        Object.assign(row, {
          voidBy: uid,
          state: 'void',
          reason: b.reason.trim(),
        });
      } else {
        const paymentRef = paymentReference(b.paymentRef);
        check(old.state === 'approved', 409, 'Сначала согласуйте расход.');
        check(
          paymentRef &&
            validDate(b.paidDate) &&
            b.paidDate >= old.date &&
            usdCents(b.amountUsd) === old.amountCents,
          400,
          'Сверьте сумму, дату и номер платежа с документом.',
        );
        const marker = db.doc(proofPath(paymentRef));
        check(
          !(await tx.get(marker)).exists,
          409,
          'Номер платежа уже использован.',
        );
        tx.create(marker, {
          action: 'pay_business_cost',
          by: uid,
          costId: id,
          at: FieldValue.serverTimestamp(),
          amountCents: old.amountCents,
          currency: 'USD',
          reference: paymentRef,
          paidDate: b.paidDate,
        });
        Object.assign(row, {
          paidBy: uid,
          state: 'paid',
          paymentRef,
          paidDate: b.paidDate,
        });
      }
      tx.set(ref, row);
    }
    tx.create(ref.collection('events').doc(String(row.version)), {
      action,
      by: uid,
      at: FieldValue.serverTimestamp(),
      record: row,
    });
    return row;
  });
}
export function registerBusinessCosts(app: Express) {
  app.all(
    '/api/admin/business-costs',
    createRateLimiter({ windowMs: 60000, max: () => 90, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const user = await requireUser(req);
        if (!user) return res.sendStatus(401);
        if (!(await isLedgerAdmin(user))) return res.sendStatus(403);
        if (req.method === 'GET')
          return res.json({
            rows: await businessCosts(db, String(req.query.destination || '')),
          });
        if (req.method !== 'POST') return res.sendStatus(405);
        return res.json(await write(db, user, req.body ?? {}));
      } catch (e) {
        if (e instanceof Reject)
          return res.status(e.status).json({ error: e.message });
        return res
          .status(503)
          .json({
            error:
              'Журнал недоступен. Обновите список перед повторной отправкой.',
          });
      }
    },
  );
}
