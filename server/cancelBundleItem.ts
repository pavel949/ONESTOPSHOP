import { createHash } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import type { Express } from 'express';
import { splitDiscount } from '../src/domain/bundle83';
import { ledgerDb, requireUser, isLedgerAdmin } from './ledger';

const valid = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{1,128}$/.test(s);
const whole = (n: unknown) => Number.isSafeInteger(n) && Number(n) > 0;
export function registerCancelBundleItem(app: Express) {
  app.post('/api/ledger/cancel-item', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const { invoiceId, confirm } = req.body || {};
    if (
      !valid(invoiceId) ||
      !invoiceId.startsWith('inv_trip_') ||
      (confirm !== undefined && (typeof confirm !== 'string' || !/^[a-f0-9]{64}$/.test(confirm)))
    )
      return res.sendStatus(400);
    try {
      const user = await requireUser(req),
        db = ledgerDb();
      if (!user) return res.sendStatus(401);
      if (!db) return res.sendStatus(503);
      const result = await db.runTransaction(async (tx) => {
        const [target, audit] = await tx.getAll(
          db.doc('invoices/' + invoiceId),
          db.doc('auditLog/itemCancel_' + invoiceId),
        );
        const buyer = target.get('userId'),
          sessionId = target.get('paymentReference');
        if (!valid(buyer) || !valid(sessionId) || (buyer !== user.uid && !(await isLedgerAdmin(user, tx))))
          return null;
        if (audit.exists)
          return confirm && confirm === audit.get('digest') && audit.get('by') === user.uid
            ? { cancelled: true, duplicate: true }
            : null;
        const session = await tx.get(db.doc('paymentSessions/' + sessionId));
        const s = session.data();
        if (
          !s ||
          s.status !== 'open' ||
          s.uid !== buyer ||
          s.reviewRequired ||
          !['manager_invoice', 'bank_wire'].includes(s.paymentMethod) ||
          s.stripeSessionId ||
          s.confirmationId
        )
          return null;
        const invoices = await tx.get(
          db.collection('invoices').where('paymentReference', '==', sessionId).where('userId', '==', buyer),
        );
        if (invoices.size < 2 || invoices.size > 40) return null;
        const rows = [];
        const seen = new Set<string>();
        for (const doc of invoices.docs) {
          const i = doc.data(),
            service = i.billingType === 'service',
            gross = i.amount + (i.discountAmount ?? 0);
          if (
            !doc.id.startsWith('inv_trip_') ||
            doc.id !== i.id ||
            !valid(i.referenceId) ||
            seen.has(i.referenceId) ||
            !valid(i.payeeId) ||
            i.payeeId === buyer ||
            (!service && i.billingType !== 'rental') ||
            i.paymentMethod !== s.paymentMethod ||
            i.status !== 'unpaid' ||
            i.cancelledAt ||
            i.confirmationId ||
            i.reviewRequired ||
            i.slotReservationId ||
            !whole(gross) ||
            !whole(i.amount) ||
            gross < i.amount ||
            typeof i.appliedCommissionPct !== 'number' ||
            !Number.isFinite(i.appliedCommissionPct) ||
            i.appliedCommissionPct < 0 ||
            i.appliedCommissionPct > 100 ||
            i.platformCommission !== Math.round(i.amount * (i.appliedCommissionPct / 100)) ||
            i.providerPayout !== i.amount - i.platformCommission
          )
            return null;
          seen.add(i.referenceId);
          const order = await tx.get(db.doc((service ? 'serviceTickets/' : 'bookings/') + i.referenceId));
          if (
            order.get('status') !== 'pending' ||
            order.get('directOrderId') ||
            order.get('userId') !== buyer ||
            order.get('paymentReference') !== sessionId ||
            order.get('paymentMethod') !== s.paymentMethod ||
            order.get(service ? 'price' : 'totalAmount') !== i.amount ||
            order.get(service ? 'providerOwnerId' : 'stayOwnerId') !== i.payeeId
          )
            return null;
          const pillar = service ? 'services' : i.verticalKey === 'experience_charter' ? 'experiences' : 'stays';
          rows.push({ doc, i, order, pillar, gross, service });
        }
        if (
          rows.reduce((n, r) => n + r.gross, 0) !== s.grossAmountUsd ||
          rows.reduce((n, r) => n + r.i.amount, 0) !== s.netAmountUsd
        )
          return null;
        const retained = rows.filter((r) => r.doc.id !== invoiceId);
        const removed = rows.find((r) => r.doc.id === invoiceId);
        if (!removed) return null;
        const hasBundle = s.promoCode === 'BUNDLE5';
        if ((s.promoCode && !hasBundle) || s.discountPct !== (hasBundle ? 5 : 0)) return null;
        const discountPct = hasBundle && new Set(retained.map((r) => r.pillar)).size >= 2 ? 5 : 0;
        const gross = retained.reduce((n, r) => n + r.gross, 0),
          discount = Math.round((gross * discountPct) / 100);
        const shares = splitDiscount(
          retained.map((r) => r.gross),
          discount,
        );
        const preview = {
          invoiceId,
          sessionId,
          oldTotal: s.netAmountUsd,
          total: gross - discount,
          discount,
          items: retained.map((r, k) => ({ id: r.doc.id, amount: r.gross - shares[k] })),
        };
        const digest = createHash('sha256')
          .update(
            JSON.stringify([
              preview,
              user.uid,
              session.updateTime,
              rows.map((r) => [r.doc.updateTime, r.order.updateTime]),
            ]),
          )
          .digest('hex');
        if (!confirm) return { ...preview, digest };
        if (confirm !== digest) return null;
        const locks = removed.service
          ? []
          : (await tx.get(db.collection('inventoryLocks').where('bookingId', '==', removed.i.referenceId))).docs;
        if (locks.length + retained.length * 2 > 480) return null;
        const at = FieldValue.serverTimestamp(),
          promo = discountPct ? 'BUNDLE5' : FieldValue.delete();
        // Give the cancelled item a distinct closed reference. It remains visible in the ledger
        // but can never be collected together with the remaining items.
        const closed = 'cancel_' + digest;
        tx.create(db.doc('paymentSessions/' + closed), {
          ...s,
          sessionId: closed,
          originalSessionId: sessionId,
          status: 'cancelled',
          grossAmountUsd: removed.gross,
          netAmountUsd: removed.i.amount,
          cancelledAt: at,
        });
        tx.update(target.ref, {
          cancelledAt: at,
          paymentReference: closed,
          originalSessionId: sessionId,
          updatedAt: at,
        });
        tx.update(removed.order.ref, {
          status: 'cancelled',
          paymentReference: closed,
          originalSessionId: sessionId,
          updatedAt: at,
        });
        for (const lock of locks) tx.delete(lock.ref);
        for (const [k, r] of retained.entries()) {
          const amount = preview.items[k].amount;
          const platformCommission = Math.round(amount * (r.i.appliedCommissionPct / 100));
          const split = { platformCommission, providerPayout: amount - platformCommission };
          const common = { updatedAt: at, promoCode: promo };
          const d = shares[k] || FieldValue.delete();
          tx.update(r.doc.ref, { ...common, ...split, amount, discountAmount: d });
          tx.update(r.order.ref, {
            ...common,
            ...(r.service
              ? { price: amount, discountAmount: d }
              : { ...split, totalAmount: amount, promoDiscountAmount: d }),
          });
        }
        tx.update(session.ref, {
          grossAmountUsd: gross,
          netAmountUsd: preview.total,
          discountPct,
          promoCode: promo,
          updatedAt: at,
        });
        tx.create(audit.ref, { ...preview, digest, action: 'cancel_bundle_item', by: user.uid, at });
        tx.create(db.doc('users/' + buyer + '/notifications/itemCancel_' + invoiceId), {
          id: 'itemCancel_' + invoiceId,
          kind: 'item_cancelled',
          titleRu: 'Позиция отменена. К оплате ' + preview.total + ' USD',
          titleEn: 'Item cancelled. Due ' + preview.total + ' USD',
          referenceId: removed.i.referenceId,
          createdAt: at,
          read: false,
        });
        return { cancelled: true, duplicate: false, total: preview.total };
      });
      return result ? res.json(result) : res.sendStatus(409);
    } catch {
      return res.sendStatus(503);
    }
  });
}
