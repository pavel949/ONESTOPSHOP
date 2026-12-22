import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { isLedgerAdmin, ledgerDb, requireUser, settlementReady } from './ledger';

type Action = 'accept' | 'complete';
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
class Conflict extends Error {}

/** A supplier can attest delivery. Only a separate settlement request can move money. */
export async function fulfillService(
  db: Firestore,
  uid: string,
  ticketId: string,
  invoiceId: string,
  action: Action,
) {
  if (!validId(ticketId) || !validId(invoiceId) || !['accept', 'complete'].includes(action)) throw new Conflict();
  return db.runTransaction(async (tx) => {
    const ref = db.collection('serviceTickets').doc(ticketId);
    const [ticket, invoice] = await tx.getAll(ref, db.collection('invoices').doc(invoiceId));
    const t = ticket.data();
    const inv = invoice.data();
    if (
      !t ||
      !inv ||
      t.id !== ticketId ||
      inv.id !== invoiceId ||
      t.providerOwnerId !== uid ||
      !validId(t.providerId) ||
      !t.userId ||
      t.userId === uid ||
      inv.payeeId !== uid ||
      inv.userId !== t.userId ||
      inv.referenceId !== ticketId ||
      inv.billingType !== 'service' ||
      inv.status !== 'escrow' ||
      inv.stripeReviewId ||
      inv.refundStartedAt ||
      inv.reviewRequired ||
      !Number.isFinite(inv.amount) ||
      inv.amount <= 0 ||
      inv.amount !== t.price ||
      inv.paymentMethod !== t.paymentMethod ||
      inv.paymentReference !== t.paymentReference
    )
      throw new Conflict();

    if (inv.paymentMethod === 'manager_invoice' || inv.paymentMethod === 'bank_wire') {
      if (
        !validId(inv.confirmationId) ||
        !validId(inv.paymentReference) ||
        inv.settledVia !== inv.paymentMethod ||
        inv.currencyCode !== 'USD'
      )
        throw new Conflict();
      const receipt = (await tx.get(db.collection('auditLog').doc(inv.confirmationId))).data();
      if (
        !receipt ||
        receipt.action !== 'confirm_transfer' ||
        receipt.sessionId !== inv.paymentReference ||
        receipt.paymentMethod !== inv.paymentMethod ||
        receipt.currency !== inv.currencyCode ||
        !receipt.by ||
        receipt.by !== inv.confirmedBy ||
        !Array.isArray(receipt.invoiceIds) ||
        !receipt.invoiceIds.includes(invoiceId)
      )
        throw new Conflict();
    }
    const sources = await tx.getAll(
      ...['serviceProviders', 'catalogOfferings'].map((c) => db.collection(c).doc(t.providerId)),
    );
    const listings = sources.filter((s) => s.exists);
    if (listings.length !== 1 || listings[0].get('ownerId') !== uid) throw new Conflict();

    const now = FieldValue.serverTimestamp();
    const accepted = t.acceptedBy === uid && t.acceptedAt && t.acceptedInvoiceId === invoiceId;
    if (action === 'accept') {
      if (t.status === 'in_progress' && accepted) return 'in_progress';
      if (!['pending', 'assigned'].includes(t.status)) throw new Conflict();
      tx.update(ref, {
        status: 'in_progress',
        acceptedBy: uid,
        acceptedAt: now,
        acceptedInvoiceId: invoiceId,
        updatedAt: now,
      });
      return 'in_progress';
    }
    if (!accepted) throw new Conflict();
    if (t.status === 'completed' && t.fulfilledBy === uid && t.fulfilledAt) return 'completed';
    if (t.status !== 'in_progress') throw new Conflict();
    tx.update(ref, { status: 'completed', fulfilledBy: uid, fulfilledAt: now, updatedAt: now });
    return 'completed';
  });
}

/** Resolve only a customer-created service hold. Never clear a separate financial review. */
export async function setServiceReview(
  db: Firestore,
  uid: string,
  invoiceId: string,
  reason: string,
  resolve: boolean,
) {
  const ref = db.collection('invoices').doc(invoiceId);
  const log = db.collection('auditLog').doc();
  return db.runTransaction(async (tx) => {
    const inv = (await tx.get(ref)).data();
    if (
      !inv ||
      inv.id !== invoiceId ||
      inv.status !== 'escrow' ||
      inv.stripeReviewId ||
      inv.refundStartedAt ||
      inv.billingType !== 'service' ||
      !validId(inv.referenceId) ||
      inv.payeeId === uid ||
      inv.cancelledAt
    )
      throw new Conflict();
    const order = (await tx.get(db.collection('serviceTickets').doc(inv.referenceId))).data();
    if (
      !order ||
      order.status !== 'completed' ||
      order.userId !== inv.userId ||
      order.providerOwnerId !== inv.payeeId ||
      order.acceptedInvoiceId !== invoiceId
    )
      throw new Conflict();
    const at = FieldValue.serverTimestamp();
    if (resolve) {
      if (inv.userId === uid || !inv.reviewRequired || !validId(inv.serviceReviewId)) throw new Conflict();
      const original = (await tx.get(db.collection('auditLog').doc(inv.serviceReviewId))).data();
      if (original?.action !== 'service_review' || original.invoiceId !== invoiceId || original.by !== inv.userId)
        throw new Conflict();
      tx.update(ref, {
        reviewRequired: false,
        serviceReviewResolvedAt: at,
        serviceReviewId: FieldValue.delete(),
        serviceReviewReason: FieldValue.delete(),
        updatedAt: at,
      });
    } else {
      if (uid !== inv.userId) throw new Conflict();
      if (inv.reviewRequired && inv.serviceReviewId && inv.serviceReviewReason === reason) return true;
      if (inv.reviewRequired || inv.serviceReviewId) throw new Conflict();
      tx.update(ref, {
        reviewRequired: true,
        serviceReviewResolvedAt: FieldValue.delete(),
        serviceReviewId: log.id,
        serviceReviewReason: reason,
        updatedAt: at,
      });
    }
    tx.create(log, {
      action: resolve ? 'resolve_service_review' : 'service_review',
      invoiceId,
      by: uid,
      at,
      reason,
      ...(resolve ? { reviewId: inv.serviceReviewId } : {}),
    });
    return !resolve;
  });
}

export function registerFulfillment(app: Express) {
  for (const resolve of [false, true]) {
    app.post(resolve ? '/api/ledger/resolve-review' : '/api/ledger/service-review', async (req, res) => {
      const db = ledgerDb();
      if (!db || (process.env.NODE_ENV === 'production' && !settlementReady())) return res.sendStatus(503);
      const user = await requireUser(req);
      if (!user) return res.sendStatus(401);
      const { invoiceId, reason } = req.body ?? {};
      if (!validId(invoiceId) || typeof reason !== 'string' || reason.trim().length < 5 || reason.length > 500)
        return res.sendStatus(400);
      try {
        if (resolve && !(await isLedgerAdmin(user))) return res.sendStatus(403);
        const reviewRequired = await setServiceReview(db, user.uid, invoiceId, reason.trim(), resolve);
        return res.json({ reviewRequired });
      } catch (error) {
        return res.sendStatus(error instanceof Conflict ? 409 : 503);
      }
    });
  }
  app.post('/api/ledger/fulfill', async (req, res) => {
    const db = ledgerDb();
    if (!db || (process.env.NODE_ENV === 'production' && !settlementReady())) return res.sendStatus(503);
    const user = await requireUser(req);
    if (!user) return res.sendStatus(401);
    const { ticketId, invoiceId, action } = req.body ?? {};
    if (!validId(ticketId) || !validId(invoiceId) || (action !== 'accept' && action !== 'complete'))
      return res.sendStatus(400);
    try {
      return res.json({ status: await fulfillService(db, user.uid, ticketId, invoiceId, action) });
    } catch (error) {
      return res.sendStatus(error instanceof Conflict ? 409 : 503);
    }
  });
}
