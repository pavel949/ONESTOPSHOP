import { FieldValue, type Firestore } from 'firebase-admin/firestore';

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
export function reconcileStripe(db: Firestore, event: StripeEvent) {
  const obj = event.data.object;
  const { sessionId, uid } = obj.metadata ?? {};
  return db.runTransaction(async tx => {
    const marker = db.collection('stripeEvents').doc(event.id);
    if ((await tx.get(marker)).exists) return 'duplicate';
    const at = FieldValue.serverTimestamp();
    const record = (outcome: string) => {
      tx.create(marker, { type: event.type, outcome, handledAt: at, sessionId: sessionId ?? null,
        stripeSessionId: obj.id ?? null, intent: obj.payment_intent ?? null, amountCents: obj.amount_total ?? null });
      return outcome;
    };
    const expired = event.type === 'checkout.session.expired';
    if (!expired && !['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) {
      return record('ignored');
    }
    if (!sessionId || !/^chk_[a-zA-Z0-9_]{6,60}$/.test(sessionId) || !uid) return record('ignored');
    const sessionRef = db.collection('paymentSessions').doc(sessionId);
    const session = (await tx.get(sessionRef)).data();
    if (!session || session.uid !== uid || !['card','apple_pay'].includes(session.paymentMethod) ||
        !obj.id || obj.id !== session.stripeSessionId) return record('session_mismatch');
    if (!expired && obj.payment_status !== 'paid') return record('awaiting_payment');
    if (session.status !== 'open') {
      if (!expired && session.status === 'paid' && obj.payment_intent === session.stripePaymentIntent) return record('duplicate');
      return record(expired ? 'nothing_to_release' : 'status_mismatch');
    }
    const rows = (await tx.get(db.collection('invoices').where('paymentReference', '==', sessionId)
      .where('userId', '==', uid))).docs;
    const held = (reason: string) => {
      for (const row of rows) if (row.get('status') === 'unpaid') tx.update(row.ref, { reviewRequired: true, updatedAt: at });
      tx.update(sessionRef, { reviewRequired: true, reviewReason: reason, updatedAt: at });
      return record(reason);
    };
    if (!rows.length || session.reviewRequired || rows.some(row => {
      const i = row.data();
      return i.id !== row.id || i.status !== 'unpaid' || i.reviewRequired || i.cancelledAt ||
        (i.paymentMethod && i.paymentMethod !== session.paymentMethod) ||
        (i.currencyCode && i.currencyCode !== 'USD') || !['service','rental'].includes(i.billingType) ||
        typeof i.referenceId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(i.referenceId);
    })) return held('held_for_review');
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

    if (expired) {
      const locks = await Promise.all(orders.filter(o => o.ref.parent.id === 'bookings')
        .map(o => tx.get(db.collection('inventoryLocks').where('bookingId', '==', o.id))));
      for (const result of locks) for (const lock of result.docs) tx.delete(lock.ref);
      for (const order of orders) tx.update(order.ref, { status: 'cancelled', updatedAt: at });
      for (const row of rows) tx.update(row.ref, { cancelledAt: at, updatedAt: at });
      tx.update(sessionRef, { status: 'expired', updatedAt: at });
      return record('released');
    }
    if (!obj.payment_intent || !/^pi_[a-zA-Z0-9_]+$/.test(obj.payment_intent)) return held('missing_intent');
    const receipt = db.collection('stripeReceipts').doc(obj.payment_intent);
    if ((await tx.get(receipt)).exists) return held('intent_conflict');
    tx.create(receipt, { sessionId, eventId: event.id, invoiceIds: ids, amountCents: total, currency: 'usd', at });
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
    tx.update(sessionRef, { status: 'paid', paidVia: 'stripe', paidAt: at, stripePaymentIntent: obj.payment_intent });
    return record('escrow');
  });
}
