import { createHash } from 'node:crypto';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  ledgerDb,
  requireUser,
  isLedgerAdmin, isPlatformOwner,
} from './ledger';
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
type Split = { contractId: string; revision: number; amountCents: number };
export type Cost = {
  allocations?: Split[];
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
function validateAllocation(row: Cost) {
  if (row.allocations === undefined) return;
  const parts = row.allocations;
  check(
    row.source === 'general' &&
      Array.isArray(parts) &&
      parts.length >= 2 &&
      parts.length <= 20 &&
      parts.every(
        (p) =>
          p &&
          validId(p.contractId) &&
          Number.isSafeInteger(p.revision) &&
          p.revision > 0 &&
          Number.isSafeInteger(p.amountCents) &&
          p.amountCents > 0 &&
          p.amountCents <= row.amountCents,
      ) &&
      new Set(parts.map((p) => p.contractId)).size === parts.length &&
      parts.reduce((sum, p) => sum + p.amountCents, 0) === row.amountCents,
    409,
    'Укажите от 2 до 20 разных договоров. Доли должны совпадать с суммой расхода до цента.',
  );
}
async function verifyContracts(
  db: Firestore,
  tx: FirebaseFirestore.Transaction,
  row: Cost,
) {
  validateAllocation(row);
  if (!row.allocations) return;
  const docs = await tx.getAll(
    ...row.allocations.map((p) => db.doc('businessContracts/' + p.contractId)),
  );
  for (const [i, doc] of docs.entries()) {
    const a = doc.data();
    check(
      a &&
        a.state === 'active' &&
        a.destinationId === row.destinationId &&
        a.revision === row.allocations[i].revision &&
        ['properties', 'stays', 'investmentProperties'].includes(
          a.assetSource,
        ) &&
        a.start <= row.date &&
        a.end >= row.date,
      409,
      'Проверьте регион, срок и версию договора. Если условия изменились, оформите новый документ.',
    );
  }
}
export async function businessCosts(
  db: Firestore,
  destination: string,
): Promise<Cost[]> {
  check(validId(destination));
  return db.runTransaction(
    async (tx) => {
      return checkedCosts(db, tx, destination);
    },
    { readOnly: true },
  );
}
export async function checkedCosts(
  db: Firestore,
  tx: FirebaseFirestore.Transaction,
  destination: string,
) {
  const snap = await tx.get(
    db.collection('businessCosts').where('destinationId', '==', destination),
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
    validateAllocation(row);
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
}
const periods = (db: Firestore, region: string) =>
  db.collection('businessOperations/' + region + '/expenseMonths');
async function closeMonth(
  db: Firestore,
  actor: { uid: string; email?: string },
  b: Record<string, unknown>,
) {
  const { month, destinationId } = b;
  check(
    actor.email === BOOTSTRAPPED_ADMIN_EMAIL,
    403,
    'Доступно владельцу платформы.',
  );
  check(
    validId(destinationId) &&
      typeof month === 'string' &&
      /^20[0-9]{2}-(0[1-9]|1[0-2])$/.test(month) &&
      month < new Date().toISOString().slice(0, 7),
  );
  return db.runTransaction(async (tx) => {
    check(await isLedgerAdmin(actor, tx), 403, 'Доступ закрыт.');
    const ref = periods(db, destinationId).doc(month);
    check(!(await tx.get(ref)).exists, 409, 'Месяц уже закрыт.');
    const rows = (await checkedCosts(db, tx, destinationId)).filter((c) =>
      c.date.startsWith(month),
    );
    check(
      rows.length &&
        rows.every((c) => c.state === 'paid' || c.state === 'void'),
      409,
      'Нужны документы за месяц без открытых расходов.',
    );
    const amountCents = rows.reduce(
      (s, c) => s + (c.state === 'paid' ? c.amountCents : 0),
      0,
    );
    check(
      Number.isSafeInteger(amountCents) &&
        amountCents === b.amountCents &&
        rows.length === b.count,
      409,
      'Состав или сумма расходов изменились. Обновите журнал.',
    );
    const snapshot = {
      month,
      count: rows.length,
      amountCents,
      currency: 'USD',
      by: actor.uid,
      digest: createHash('sha256')
        .update(
          JSON.stringify(
            rows.map((c) => [c.id, c.version, c.state, c.amountCents]),
          ),
        )
        .digest('hex'),
      at: FieldValue.serverTimestamp(),
    };
    tx.create(ref, snapshot);
    return { ok: true };
  });
}
function accountant(
  g: FirebaseFirestore.DocumentData | undefined,
  actor: { uid: string; email?: string },
  destination: string,
) {
  return (
    !!actor.email &&
    g?.active === true &&
    g.uid === actor.uid &&
    g.role === 'accountant' &&
    g.email === actor.email &&
    g.destinationId === destination &&
    g.expiresAt?.toMillis?.() > Date.now()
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
    check(
      (await isLedgerAdmin(actor, tx)) ||
        (['submit', 'pay'].includes(action) &&
          accountant(
            (await tx.get(db.doc('businessStaff/' + actor.uid))).data(),
            actor,
            destinationId,
          )),
      403,
      'Доступ закрыт.',
    );
    const ref = db.doc('businessCosts/' + id);
    const old = (await tx.get(ref)).data() as Cost | undefined;
    const uid = actor.uid;
    // The platform owner runs an expense alone. Employees never approve or pay their own.
    const owner = await isPlatformOwner(actor, tx);
    const dateKey = action === 'submit' ? b.date : old?.date;
    if (validDate(dateKey))
      check(
        !(await tx.get(periods(db, destinationId).doc(dateKey.slice(0, 7))))
          .exists,
        409,
        'Месяц расходов закрыт.',
      );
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
      if (b.allocations !== undefined) {
        check(Array.isArray(b.allocations) && b.allocations.length <= 20);
        row.allocations = b.allocations.map(
          (p: { contractId: string; revision: number; usd: string }) => ({
            contractId: p?.contractId,
            revision: p?.revision,
            amountCents: usdCents(p?.usd),
          }),
        );
        await verifyContracts(db, tx, row);
      }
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
      if (action !== 'void') await verifyContracts(db, tx, old);
      row = { ...old, version: old.version + 1 };
      if (action === 'approve') {
        check(old.state === 'submitted', 409, 'Документ уже согласован.');
        check(old.submittedBy !== uid || owner, 403, 'Свой расход согласовать нельзя.');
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
          old.approvedBy !== uid || owner,
          403,
          'Подтвердить оплату должен другой сотрудник.',
        );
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
        const region = String(req.query.destination || '');
        const authorized = async () =>
          (await isLedgerAdmin(user)) ||
          accountant(
            (await db.doc('businessStaff/' + user.uid).get()).data(),
            user,
            region,
          );
        if (!(await authorized())) return res.sendStatus(403);
        if (req.method === 'GET') {
          const rows = await businessCosts(db, region);
          if (!(await authorized())) return res.sendStatus(403);
          const closed = (await periods(db, region).get()).docs.map(
            (d) => d.id,
          );
          const list = await db
            .collection('businessContracts')
            .where('destinationId', '==', region)
            .select(
              'title',
              'assetSource',
              'reference',
              'revision',
              'state',
              'start',
              'end',
            )
            .limit(5001)
            .get();
          if (!(await authorized())) return res.sendStatus(403);
          return res.json({
            agreements:
              list.size > 5000
                ? []
                : list.docs
                    .filter(
                      (d) =>
                        d.get('state') === 'active' &&
                        [
                          'properties',
                          'stays',
                          'investmentProperties',
                        ].includes(d.get('assetSource')),
                    )
                    .map((d) => ({ id: d.id, ...d.data() })),
            rows,
            closed,
            canClose: user.email === BOOTSTRAPPED_ADMIN_EMAIL,
          });
        }
        if (req.method !== 'POST') return res.sendStatus(405);
        if (req.body?.action === 'close')
          return res.json(await closeMonth(db, user, req.body));
        try {
          return res.json(await write(db, user, req.body ?? {}));
        } catch (err) {
          if (err instanceof Reject) throw err;
          // After a contended or unacknowledged commit, check the authoritative
          // document before reporting an outage. Never replay a payment here.
          const b = req.body ?? {};
          const key =
            b.action === 'submit' && typeof b.receipt === 'string'
              ? digest(paymentReference(b.receipt) || '')
              : b.id;
          if (typeof key === 'string' && /^[a-f0-9]{64}$/.test(key)) {
            const current = (await db.doc('businessCosts/' + key).get()).data();
            if (
              current &&
              current.destinationId === region &&
              (b.action === 'submit' || current.version !== b.version)
            )
              return res
                .status(409)
                .json({
                  error:
                    'Операция уже изменила документ. Обновите журнал и проверьте статус.',
                });
          }
          throw err;
        }
      } catch (e) {
        if (e instanceof Reject)
          return res.status(e.status).json({ error: e.message });
        return res.status(503).json({
          error:
            'Журнал недоступен. Обновите список перед повторной отправкой.',
        });
      }
    },
  );
}
