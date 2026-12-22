import {marketAvailability} from './marketAvailability';
import {basketInWindow} from './basketQuote';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { verifyOrderBinding, txReader } from './orderBindings';

export interface StripeEvent {
  id: string;
  type: string;
  data: { object: {
    id?: string;
    metadata?: { sessionId?: string; uid?: string };
    payment_status?: string;
    amount_total?: number;
    currency?: string;
    payment_intent?: string;
  } };
}

export function stripeAmountCents(amount: unknown) {
  const n = typeof amount === 'number' ? Math.round(amount * 100) : NaN;
  return Number.isSafeInteger(n) && n > 0 && n / 100 === amount ? n : NaN;
}

/** Call only after signature verification. Receipt, order and event changes commit together. */
// Reduce lock contention from concurrent deliveries for one checkout. Database
// transactions and marker documents still protect deliveries across processes.
const deliveries = new WeakMap<Firestore, Map<string, Promise<string>>>();
export async function reconcileStripe(db: Firestore, event: StripeEvent): Promise<string> {
  const key = event.data.object.metadata?.sessionId || event.id;
  let queue = deliveries.get(db);
  if (!queue) {
    queue = new Map();
    deliveries.set(db, queue);
  }
  const run = async () => {
    try {
      return await applyEvent(db, event);
    } catch (error) {
      // The emulator can close a contended transaction with INVALID_ARGUMENT
      // instead of ABORTED. Retry only this specific condition, with the same ID.
      if (!(error instanceof Error) || (error as {code?:number}).code !== 3 ||
          !error.message.includes('Transaction is invalid or closed')) throw error;
      return applyEvent(db, event);
    }
  };
  const previous = queue.get(key);
  const task = previous ? previous.then(run, run) : run();
  queue.set(key, task);
  try {
    return await task;
  } finally {
    if (queue.get(key) === task) queue.delete(key);
  }
}

function applyEvent(db: Firestore, event: StripeEvent) {
  const obj = event.data.object;
  const { sessionId, uid } = obj.metadata ?? {};
  return db.runTransaction(async tx => {
    const marker = db.collection('stripeEvents').doc(event.id);
    const at = FieldValue.serverTimestamp();
    const details = {
      type: event.type, sessionId: sessionId ?? null, stripeSessionId: obj.id ?? null,
      intent: obj.payment_intent ?? null, amountCents: obj.amount_total ?? null,
      currency: obj.currency ?? null, paymentStatus: obj.payment_status ?? null, uid: uid ?? null,
    };
    const previous = (await tx.get(marker)).data();
    if (previous) {
      // Never replay side effects, even if the retried envelope has changed.
      if (Object.entries(details).some(([key, value]) => key in previous && previous[key] !== value)) {
        if (!previous.conflictAt) tx.update(marker, { conflictAt: at, reviewRequired: true });
        return 'event_conflict';
      }
      return 'duplicate';
    }
    const record = (outcome: string) => {
      tx.create(marker, { ...details, outcome, handledAt: at });
      return outcome;
    };
    const expired = event.type === 'checkout.session.expired';
    const failed = event.type === 'checkout.session.async_payment_failed';
    const pending = event.type === 'checkout.session.completed' && obj.payment_status === 'unpaid';
    if (!expired && !failed && !['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
      return record('ignored');
    }
    if (!sessionId || !/^chk_[a-zA-Z0-9_]{6,60}$/.test(sessionId) || !uid) return record('ignored');
    const sessionRef = db.collection('paymentSessions').doc(sessionId);
    const sessionDoc = await tx.get(sessionRef);
    const session = sessionDoc.data();
    if (!session || session.uid !== uid || !['card','apple_pay'].includes(session.paymentMethod) ||
        !obj.id || obj.id !== session.stripeSessionId) return record('session_mismatch');
    if (expired && session.status !== 'open') return record('nothing_to_release');
    const rows = (await tx.get(db.collection('invoices').where('paymentReference', '==', sessionId)
      .where('userId', '==', uid))).docs;
    const held = async (reason: string) => {
      const refs = rows.filter(row => row.get('status') === 'paid').map(row => db.collection('payouts').doc(row.id));
      const payouts = refs.length ? await tx.getAll(...refs) : [];
      const hold = {reviewRequired:true, stripeReviewId:event.id, updatedAt:at};
      for (const payout of payouts) {
        if (payout.get('status') === 'queued') tx.update(payout.ref, {...hold,status:'held'});
      }
      for (const row of rows) {
        if (['unpaid','escrow','paid'].includes(row.get('status'))) tx.update(row.ref, hold);
      }
      tx.create(db.collection('stripeReviews').doc(event.id), {
        id:event.id, type:event.type, reason, status:'open', createdAt:at,
        sessionId, invoiceIds:rows.map(row => row.id), amountCents:details.amountCents, currency:details.currency,
      });
      // Preserve the first reason for manual reconciliation. Never reopen a terminal order.
      if (!session.reviewRequired) tx.update(sessionRef, {
        reviewRequired: true, reviewReason: reason, reviewEventId: event.id, updatedAt: at,
      });
      return record(reason);
    };
    const intent = obj.payment_intent;
    const bound = session.stripePaymentIntent ?? session.stripePendingIntent ?? session.stripeFailedIntent;
    if ((!expired || intent != null) && (typeof intent !== 'string' || !/^pi_[a-zA-Z0-9_]{1,200}$/.test(intent))) {
      return held('missing_intent');
    }
    if (bound && bound !== intent) return held('intent_conflict');
    if (!expired && (obj.amount_total !== stripeAmountCents(session.netAmountUsd) || obj.currency !== 'usd')) {
      return held('amount_mismatch');
    }
    if (expired && (obj.payment_status === 'paid' || session.stripePendingIntent)) return held('status_mismatch');
    if (failed && obj.payment_status !== 'unpaid') return held('status_mismatch');
    if (!expired && !failed && !pending && obj.payment_status !== 'paid') return held('status_mismatch');
    if (session.status !== 'open') {
      // Out-of-order initial updates and repeat terminal events cannot regress the session.
      if (pending && bound === intent) return record('stale');
      if (session.status === 'failed' && failed && bound === intent) return record('duplicate');
      if (session.status === 'paid' && obj.payment_status === 'paid' && session.stripePaymentIntent === intent) {
        return record('duplicate');
      }
      return held('status_mismatch');
    }
    if (!rows.length || session.reviewRequired || rows.some(row => {
      const i = row.data();
      return i.id !== row.id || i.status !== 'unpaid' || i.reviewRequired || i.cancelledAt ||
        (i.paymentMethod && i.paymentMethod !== session.paymentMethod) ||
        (i.currencyCode && i.currencyCode !== 'USD') || !['service','rental'].includes(i.billingType) ||
        typeof i.referenceId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(i.referenceId);
    })) return held('held_for_review');
    if (!expired && !failed && !basketInWindow(sessionDoc, rows)) return held('quote_expired');
    const ids = rows.map(row => row.id).sort();
    if (!Array.isArray(session.stripeInvoiceIds) ||
        JSON.stringify(ids) !== JSON.stringify(session.stripeInvoiceIds)) return held('invoice_mismatch');
    const total = rows.reduce((sum, row) => sum + stripeAmountCents(row.get('amount')), 0);
    if (!Number.isSafeInteger(total) || total !== stripeAmountCents(session.netAmountUsd) ||
        (!expired && (obj.amount_total !== total || obj.currency !== 'usd'))) return held('amount_mismatch');

    const orderRefs = rows.map(row => db.collection(row.get('billingType') === 'service' ? 'serviceTickets' : 'bookings')
      .doc(row.get('referenceId')));
    if (new Set(orderRefs.map(ref => ref.path)).size !== rows.length) return held('order_mismatch');
    const orders = await tx.getAll(...orderRefs);
    if (orders.some(order => order.get('userId') !== uid || order.get('status') !== 'pending' ||
        order.get('paymentReference') !== sessionId)) return held('order_mismatch');

    if (!expired && !failed && !pending && orders.some(order => order.get('calendarDecision') === 'unavailable')) {
      return held('calendar_unavailable');
    }
    const receipt = intent ? db.collection('stripeReceipts').doc(intent) : null;
    if (receipt) {
      const [settled, review] = await tx.getAll(receipt, db.collection('stripeReviewIntents').doc(intent!));
      if (review.exists) return held('held_for_review');
      if (settled.exists) return held('intent_conflict');
    }
    if (pending) {
      if (session.stripePendingIntent === intent) return record('duplicate');
      tx.update(sessionRef, { stripePendingIntent: intent, updatedAt: at });
      return record('awaiting_payment');
    }
    if (expired || failed) {
      const locks = await Promise.all(orders.filter(o => o.ref.parent.id === 'bookings')
        .map(o => tx.get(db.collection('inventoryLocks').where('bookingId', '==', o.id))));
      for (const result of locks) for (const lock of result.docs) tx.delete(lock.ref);
      for (const order of orders) tx.update(order.ref, { status: 'cancelled', updatedAt: at });
      for (const row of rows) tx.update(row.ref, { cancelledAt: at, updatedAt: at });
      tx.update(sessionRef, failed
        ? { status: 'failed', stripePendingIntent: FieldValue.delete(), stripeFailedIntent: intent, failedAt: at, updatedAt: at }
        : { status: 'expired', updatedAt: at });
      if (failed) {
        const id = 'failed_' + sessionId;
        tx.create(db.collection('users').doc(uid).collection('notifications').doc(id), {
          id, kind: 'payment_failed', referenceId: sessionId, read: false, createdAt: at,
          titleRu: 'Оплата не прошла. Заказ отменён', titleEn: 'Payment failed. Order cancelled.',
        });
      }
      return record(failed ? 'failed' : 'released');
    }
    for(const order of orders){
      if(await marketAvailability(db,order,tx))return held('calendar_unavailable');
    }
    try {
      // Payee, owner, destination, listing, rate and commission must match the canonical listing
      // before any money moves to escrow.
      for (const row of rows) await verifyOrderBinding(db, row.data() as never,
        { ...(session as { uid: string | null; paymentMethod: string; netAmountUsd: number }), uid, sessionId }, txReader(tx));
    } catch { return held('order_mismatch'); }
    tx.create(receipt!, { sessionId, eventId: event.id, invoiceIds: ids, amountCents: total, currency: 'usd', at });
    for (const order of orders) {
      if (order.ref.parent.id === 'bookings') tx.update(order.ref, { status: 'escrow', updatedAt: at });
    }
    for (const row of rows) {
      tx.update(row.ref, { status: 'escrow', settledVia: 'stripe', updatedAt: at });
      const id = 'pay_' + row.id;
      tx.set(db.collection('users').doc(uid).collection('notifications').doc(id), {
        id, kind: 'payment_escrow', referenceId: row.get('referenceId'), read: false, createdAt: at,
        titleRu: 'Оплата получена и защищена', titleEn: 'Payment received and held in escrow',
      });
    }
    tx.update(sessionRef, { status: 'paid', paidVia: 'stripe', paidAt: at, stripePendingIntent: FieldValue.delete(), stripePaymentIntent: intent });
    return record('escrow');
  });
}
