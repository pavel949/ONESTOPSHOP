import { createHash } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import type { DirectAction, DirectCommand, DirectOrder } from '../src/domain/direct';
import { ledgerDb, requireUser, isLedgerAdmin, settlementReady } from './ledger';
import { createDirectOrder } from './directOrder';
import { clientIp, createRateLimiter } from './security';

const day = 86400000;
export function commissionDays() {
  const days = Number(process.env.DIRECT_COMMISSION_DAYS ?? 7);
  return Number.isInteger(days) && days > 0 && days <= 365 ? days : 0;
}
const messages: Record<DirectAction, [string, string]> = {
  message: ['Новое сообщение по заказу', 'New order message'],
  accept: ['Поставщик принял заказ', 'Supplier accepted your order'],
  cancel: ['Заказ отменён', 'Order cancelled'],
  receive: ['Поставщик подтвердил получение денег', 'Supplier recorded payment'],
  complete: ['Подтвердите исполнение или откройте спор', 'Review the delivered service'],
  approve: ['Услуга принята, комиссия начислена', 'Service accepted and fee accrued'],
  dispute: ['Открыт спор', 'Dispute opened'],
  resolve: ['Решение по спору зарегистрировано', 'Dispute resolved'],
  refund: ['Зарегистрирован возврат от поставщика', 'Supplier refund recorded'],
  claim: ['Перевод комиссии ожидает сверки', 'Commission pending reconciliation'],
  collect: ['Поступление комиссии подтверждено', 'Commission receipt confirmed'],
  reject: ['Проверьте данные перевода комиссии', 'Check commission transfer details'],
  remind: ['Просрочена оплата комиссии', 'Commission overdue'],
};
class Failure extends Error {
  constructor(public status = 409) {
    super();
  }
}
function check(value: unknown, status = 409): asserts value {
  if (!value) throw new Failure(status);
}
const cents = (v: number) => Math.round(v * 100);
const digest = (s: string) => createHash('sha256').update(s.toUpperCase().replace(/ /g, '')).digest('hex');
const monetary = ['receive', 'refund', 'claim', 'collect'];
async function apply(db: Firestore, uid: string, admin: boolean, cmd: DirectCommand) {
  const { id, action, amountUsd } = cmd ?? {};
  check(typeof id === 'string' && /^direct_[a-f0-9]{64}$/.test(id) && Object.hasOwn(messages, action), 400);
  const reference =
    typeof cmd.reference === 'string' ? cmd.reference.trim().replace(/ +/g, ' ').toUpperCase() : '';
  const reason = typeof cmd.reason === 'string' ? cmd.reason.trim() : '';
  const money = monetary.includes(action);
  const explain = ['dispute', 'resolve', 'reject', 'cancel'].includes(action);
  if (money)
    check(
      /^[A-Z0-9][A-Z0-9 ./_:-]{3,127}$/.test(reference) &&
        typeof amountUsd === 'number' &&
        amountUsd > 0 &&
        Number.isSafeInteger(cents(amountUsd)) &&
        cents(amountUsd) / 100 === amountUsd,
      400,
    );
  if (explain) check(reason.length >= 5 && reason.length <= 500, 400);
  const ref = db.doc('directOrders/' + id);
  return db.runTransaction(async (tx) => {
    const r = (await tx.get(ref)).data() as DirectOrder;
    check(r && r.id === id, 404);
    const buyer = uid === r.buyerId,
      supplier = uid === r.supplierId,
      operator = admin && !buyer && !supplier;
    const supplierAction = ['accept', 'receive', 'complete', 'claim'].includes(action);
    check(
      action === 'cancel' || action === 'message'
        ? buyer || supplier || operator
        : supplierAction
          ? supplier
          : ['approve', 'dispute'].includes(action)
            ? buyer
            : operator,
      403,
    );
    const now = new Date().toISOString();
    const receipt =
      action === 'collect'
        ? db.doc('auditLog/offline_' + digest(reference))
        : db.doc('directReferences/' + digest(r.supplierId + ':' + reference));
    if (money && action !== 'claim') {
      const used = await tx.get(receipt);
      if (used.exists) {
        check(used.get('orderId') === id && used.get('action') === action && used.get('amountUsd') === amountUsd);
        return { ok: true, duplicate: true };
      }
    }
    const duplicate = { ok: true, duplicate: true };
    const paidBefore = r.payments.reduce((sum, p) => sum + cents(p.amountUsd), 0);
    const due = cents(r.commissionUsd) - paidBefore;
    check(due >= 0 && paidBefore === cents(r.collectedUsd));
    const patch: Record<string, unknown> = { updatedAt: now };
    if (r.dispute)
      check(action === 'message' || action === 'resolve' || action === 'refund' || action === 'dispute');
    switch (action) {
      case 'message': {
        const sender = buyer ? 'buyer' : supplier ? 'supplier' : 'admin';
        check(
          typeof cmd.messageId === 'string' &&
            /^[a-f0-9-]{36}$/i.test(cmd.messageId) &&
            reason.length > 0 &&
            reason.length <= 500,
          400,
        );
        const messages = r.messages ?? [];
        const prior = messages.find((m) => m.id === cmd.messageId);
        if (prior) {
          check(prior.sender === sender && prior.text === reason);
          return duplicate;
        }
        check(messages.length < 100 && !['cancelled', 'refunded', 'approved'].includes(r.status));
        patch.messages = [...messages, { id: cmd.messageId, sender, text: reason, at: now }];
        break;
      }
      case 'accept':
        if (r.status === 'accepted') return duplicate;
        check(r.status === 'requested');
        patch.status = 'accepted';
        break;
      case 'cancel':
        if (r.status === 'cancelled') return duplicate;
        check(r.status === 'requested' || (!buyer && r.status === 'accepted'));
        patch.status = 'cancelled';
        patch.cancelReason = reason;
        break;
      case 'receive':
        check(r.status === 'accepted' && amountUsd === r.amountUsd);
        patch.status = 'received';
        patch.receivedAt = now;
        break;
      case 'complete':
        if (r.status === 'completed') return duplicate;
        check(r.status === 'received');
        patch.status = 'completed';
        patch.completedAt = now;
        break;
      case 'approve':
        if (r.status === 'approved') return duplicate;
        check(r.status === 'completed' && r.receivedAt && (r.termDays ?? commissionDays()));
        patch.status = 'approved';
        patch.approvedAt = now;
        patch.dueAt = new Date(Date.parse(now) + (r.termDays ?? commissionDays()) * day).toISOString();
        break;
      case 'dispute':
        if (r.dispute === reason) return duplicate;
        check(!r.dispute && ['received', 'completed'].includes(r.status));
        patch.dispute = reason;
        break;
      case 'resolve':
        check(r.dispute);
        patch.dispute = FieldValue.delete();
        patch.resolution = reason;
        break;
      case 'refund':
        check(['received', 'completed'].includes(r.status) && amountUsd === r.amountUsd);
        patch.status = 'refunded';
        patch.refundedAt = now;
        patch.dispute = FieldValue.delete();
        break;
      case 'claim':
      case 'collect': {
        check(r.status === 'approved' && cents(amountUsd) <= due);
        if (r.claim) {
          check(r.claim.reference === reference && r.claim.amountUsd === amountUsd);
          if (action === 'claim') return duplicate;
        }
        if (action === 'claim') {
          check(!(await tx.get(db.doc('auditLog/offline_' + digest(reference)))).exists);
          patch.claim = { amountUsd, reference };
          patch.rejection = FieldValue.delete();
        } else {
          patch.claim = FieldValue.delete();
          patch.payments = [...r.payments, { amountUsd, reference, at: now }];
          patch.collectedUsd = (paidBefore + cents(amountUsd)) / 100;
        }
        break;
      }
      case 'reject':
        check(r.claim);
        patch.claim = FieldValue.delete();
        patch.rejection = reason;
        break;
      case 'remind':
        check(
          r.status === 'approved' &&
            due > 0 &&
            !r.claim &&
            r.dueAt &&
            now >= r.dueAt &&
            (!r.lastReminderAt || Date.parse(now) - Date.parse(r.lastReminderAt) >= day),
        );
        patch.lastReminderAt = now;
        break;
    }
    const audit = db.collection('auditLog').doc();
    const event = {
      orderId: id,
      action,
      by: uid,
      at: now,
      ...(money ? { amountUsd, reference, currency: 'USD' } : {}),
      ...(explain ? { reason } : {}),
    };
    if (money && action !== 'claim') tx.create(receipt, event);
    tx.create(audit, { ...event, action: 'direct_' + action });
    tx.update(ref, patch);
    const targets = ['remind', 'collect', 'claim', 'reject'].includes(action)
      ? [r.supplierId]
      : [r.buyerId, r.supplierId];
    for (const user of targets) {
      if (action === 'message' && user === uid) continue;
      tx.create(db.doc('users/' + user + '/notifications/' + audit.id), {
        id: audit.id,
        kind: 'direct_' + action,
        referenceId: id,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
        titleRu: messages[action][0],
        titleEn: messages[action][1],
      });
    }
    return { ok: true, duplicate: false };
  });
}

export function registerDirect(app: Express) {
  const base = '/api/ledger/direct';
  app.use(base, createRateLimiter({ windowMs: 60000, max: () => 180, key: clientIp }));
  async function handle(req: Request, res: Response, op: 'list' | 'action' | 'create') {
    res.set('Cache-Control', 'private, no-store');
    try {
      const db = ledgerDb();
      check(db && settlementReady(), 503);
      const user = await requireUser(req);
      check(user, 401);
      if (op === 'create') {
        check(commissionDays(), 503);
        return res.json(await createDirectOrder(db, user.uid, req.body, commissionDays()));
      }
      if (op === 'action') return res.json(await apply(db, user.uid, await isLedgerAdmin(user), req.body));
      const role = req.query.role;
      check(role === 'admin' || role === 'buyer' || role === 'supplier', 400);
      const all = db.collection('directOrders');
      if (role === 'admin') check(await isLedgerAdmin(user), 403);
      const result = await (
        role === 'admin' ? all : all.where(role === 'buyer' ? 'buyerId' : 'supplierId', '==', user.uid)
      ).get();
      const rows = result.docs.map((doc) => {
        const row = doc.data();
        if (role === 'buyer') {
          for (const key of [
            'claim',
            'dueAt',
            'commissionRatePct',
            'commissionSource',
            'termDays',
            'rejection',
            'lastReminderAt',
          ])
            delete row[key];
          Object.assign(row, { commissionUsd: 0, collectedUsd: 0, payments: [] });
        }
        return row;
      });
      return res.json(rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    } catch (err) {
      const status = err instanceof Failure ? err.status : (err as { code?: unknown })?.code ? 503 : 409;
      return res.status(status).json({ error: 'Direct order request refused' });
    }
  }
  app.get(base, (req, res) => handle(req, res, 'list'));
  app.post(base + '/create', (req, res) => handle(req, res, 'create'));
  app.post(base + '/action', (req, res) => handle(req, res, 'action'));
}
