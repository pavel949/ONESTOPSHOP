import type {
  Firestore,
  Transaction,
  DocumentData,
} from 'firebase-admin/firestore';
import { FieldValue } from 'firebase-admin/firestore';

const valid = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
type Check = (ok: unknown, status?: number) => asserts ok;
export async function slotInvoice(
  db: Firestore,
  tx: Transaction,
  uid: string,
  id: unknown,
  choice: unknown,
  link: boolean,
  check: Check,
) {
  check(valid(id) && (!link || valid(choice)));
  const slot = db.collection('slotReservations').doc(id);
  const row = (await tx.get(slot)).data();
  check(row && row.buyerId === uid && row.ownerId !== uid, 403);
  if (link && row.invoiceId === choice) {
    const saved = await tx.get(db.collection('invoices').doc(row.invoiceId));
    check(saved.get('slotReservationId') === id, 409);
    return { id, invoiceId: row.invoiceId };
  }
  check(
    !row.invoiceId &&
      !row.orderId &&
      ['confirmed', 'fulfilled', 'disputed'].includes(row.status) &&
      ['service', 'flowers'].includes(row.kind) &&
      valid(row.listingId) &&
      valid(row.destinationId),
    409,
  );
  const sources = ['serviceProviders', 'catalogOfferings'];
  const listings = (
    await tx.getAll(
      ...sources.map((source) => db.collection(source).doc(row.listingId)),
    )
  ).filter((s) => s.exists);
  check(
    listings.length === 1 &&
      listings[0].ref.parent.id === row.source &&
      listings[0].get('ownerId') === row.ownerId &&
      listings[0].get('destinationId') === row.destinationId,
    409,
  );
  const tickets = await tx.get(
    db
      .collection('serviceTickets')
      .where('userId', '==', uid)
      .where('providerId', '==', row.listingId)
      .where('dateScheduled', '==', row.date)
      .limit(26),
  );
  check(tickets.size <= 25, 409);
  const matches: { id: string; order: string; amount: number }[] = [];
  const eligible = (order: DocumentData) =>
    order.providerOwnerId === row.ownerId &&
    order.destinationId === row.destinationId &&
    !order.directOrderId &&
    !order.cancelledAt &&
    ['pending', 'assigned', 'in_progress', 'completed'].includes(
      order.status,
    ) &&
    (order.quantity ?? 1) === row.quantity &&
    ['bank_wire', 'manager_invoice'].includes(order.paymentMethod) &&
    valid(order.paymentReference) &&
    Number.isFinite(order.price) &&
    order.price > 0;
  for (const ticket of tickets.docs) {
    const order = ticket.data();
    if (order.id !== ticket.id || !eligible(order)) continue;
    const invoices = await tx.get(
      db.collection('invoices').where('referenceId', '==', ticket.id).limit(2),
    );
    if (invoices.size !== 1) continue;
    const doc = invoices.docs[0],
      i = doc.data();
    if (
      i.id !== doc.id ||
      !valid(i.id) ||
      i.userId !== uid ||
      i.payeeId !== row.ownerId ||
      i.billingType !== 'service' ||
      i.amount !== order.price ||
      i.paymentMethod !== order.paymentMethod ||
      i.paymentReference !== order.paymentReference ||
      i.destinationId !== row.destinationId ||
      i.currencyCode !== 'USD' ||
      i.settledVia !== i.paymentMethod ||
      i.slotReservationId ||
      i.cancelledAt ||
      i.refundStartedAt ||
      i.payoutSentAt ||
      !['escrow', 'paid'].includes(i.status) ||
      !valid(i.confirmationId)
    )
      continue;
    const [session, proof, payout] = await tx.getAll(
      db.doc('paymentSessions/' + i.paymentReference),
      db.doc('auditLog/' + i.confirmationId),
      db.doc('payouts/' + i.id),
    );
    if (
      session.get('uid') !== uid ||
      session.get('status') !== 'paid' ||
      session.get('confirmationId') !== i.confirmationId ||
      session.get('paymentMethod') !== i.paymentMethod ||
      session.get('netAmountUsd') !== proof.get('amount') ||
      proof.get('action') !== 'confirm_transfer' ||
      proof.get('by') !== i.confirmedBy ||
      !i.confirmedBy ||
      proof.get('currency') !== 'USD' ||
      proof.get('sessionId') !== i.paymentReference ||
      proof.get('paymentMethod') !== i.paymentMethod ||
      !Array.isArray(proof.get('invoiceIds')) ||
      !proof.get('invoiceIds').includes(i.id) ||
      (i.status === 'paid'
        ? payout.get('status') !== 'queued' ||
          payout.get('payeeId') !== row.ownerId
        : payout.exists)
    )
      continue;
    matches.push({ id: i.id, order: ticket.id, amount: i.amount });
  }
  if (!link) return { matches };
  const selected = matches.find((x) => x.id === choice);
  check(selected, 409);
  const at = FieldValue.serverTimestamp();
  tx.update(slot, {
    invoiceId: selected.id,
    ticketId: selected.order,
    linkedAt: at,
  });
  tx.update(db.collection('invoices').doc(selected.id), {
    slotReservationId: id,
    updatedAt: at,
  });
  const entry = {
    invoiceId: selected.id,
    slotReservationId: id,
    ticketId: selected.order,
    at,
    by: uid,
    action: 'link_slot',
  };
  tx.create(slot.collection('events').doc('invoice'), entry);
  tx.create(db.collection('auditLog').doc('slotInvoice_' + selected.id), entry);
  return { id, invoiceId: selected.id };
}
