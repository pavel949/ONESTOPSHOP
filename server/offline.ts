import {stayRange} from '../src/domain/realEstate';
import { paymentReference } from '../src/domain/paymentReference';
import { createHash } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { FieldValue, type Firestore, type DocumentData, type Transaction } from 'firebase-admin/firestore';
import { requireUser, ledgerDb, isLedgerAdmin } from './ledger';

const rails = ['manager_invoice', 'bank_wire'];
const validId = (s: unknown): s is string => typeof s === 'string' && /^[\w-]{1,160}$/.test(s);
const cents = (n: unknown) =>
  typeof n === 'number' &&
  n >= 0 &&
  Number.isSafeInteger(Math.round(n * 100)) &&
  Math.abs(n * 100 - Math.round(n * 100)) < 0.000001
    ? Math.round(n * 100)
    : -1;

function balanced(i: DocumentData) {
  return (
    cents(i.amount) > 0 &&
    cents(i.providerPayout) >= 0 &&
    cents(i.platformCommission) >= 0 &&
    cents(i.amount) === cents(i.providerPayout) + cents(i.platformCommission)
  );
}
function documentHash(raw: unknown) {
  const reference = paymentReference(raw);
  return reference ? createHash('sha256').update(reference.replace(/ /g, '')).digest('hex') : null;
}

function payoutProofMatches(invoiceId: string, payout: DocumentData, proof?: DocumentData, marker?: DocumentData) {
  return proof?.invoiceId === invoiceId && proof.currency === 'USD' && proof.amountUsd === payout.amountUsd &&
    proof.payeeId === payout.payeeId && proof.by === payout.sentBy && !!proof.by &&
    marker?.action === 'reserve_payout_reference' && marker.invoiceId === invoiceId &&
    marker.by === proof.by && documentHash(proof.reference) === payout.disbursementId;
}

function receiptMatches(i: DocumentData, receipt?: DocumentData) {
  return (
    i.currencyCode === 'USD' &&
    i.settledVia === i.paymentMethod &&
    receipt?.action === 'confirm_transfer' &&
    !!paymentReference(receipt.reference) &&
    i.confirmationId === 'offline_' + documentHash(receipt.reference) &&
    receipt.sessionId === i.paymentReference &&
    receipt.paymentMethod === i.paymentMethod &&
    receipt.currency === 'USD' &&
    Array.isArray(receipt.invoiceIds) &&
    receipt.invoiceIds.includes(i.id) &&
    receipt.by === i.confirmedBy
  );
}

async function report(db: Firestore) {
  // Read a single consistent snapshot. Fail the report instead of returning partial totals.
  return db.runTransaction((tx) => readOfflineRows(db, tx), {readOnly:true});
}

// Shared proof validation for the business dashboard; source metadata stays on the server.
export async function readOfflineRows(db: Firestore, tx: Transaction, metadata?: Map<string, DocumentData>) {
      const invoices = await tx.get(db.collection('invoices').where('paymentMethod', 'in', rails));
      const refs = new Set<string>();
      for (const doc of invoices.docs) {
        const i = doc.data();
        metadata?.set(doc.id, i);
        if (validId(i.paymentReference)) refs.add('paymentSessions/' + i.paymentReference);
        if (validId(i.confirmationId)) refs.add('auditLog/' + i.confirmationId);
        if (i.status === 'paid') {
          refs.add('payouts/' + doc.id);
          refs.add('auditLog/sent_' + doc.id);
          refs.add('auditLog/release_' + doc.id);
        }
        if (i.status === 'refunded') {
          refs.add('auditLog/refund_' + doc.id);
          if (validId(i.refundConfirmationId)) refs.add('auditLog/' + i.refundConfirmationId);
        }
      }
      const data = new Map<string, DocumentData>();
      const read = async (paths: string[]) => {
        for (let j = 0; j < paths.length; j += 200) {
          const docs = await tx.getAll(...paths.slice(j, j + 200).map((path) => db.doc(path)));
          for (const d of docs) if (d.exists) data.set(d.ref.path, d.data()!);
        }
      };
      await read([...refs]);
      const documents = new Set<string>();
      for (const invoice of invoices.docs) {
        const id = data.get('payouts/' + invoice.id)?.disbursementId;
        if (typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)) {
          documents.add('offlineDisbursements/' + id);
          documents.add('auditLog/offline_' + id);
        }
      }
      await read([...documents]);
      const batches = new Map<string, { sum: number; count: number }>();
      for (const doc of invoices.docs) {
        const i = doc.data();
        if (!i.confirmationId) continue;
        const group = batches.get(i.confirmationId) ?? { sum: 0, count: 0 };
        group.sum += cents(i.amount);
        group.count++;
        batches.set(i.confirmationId, group);
      }
      return invoices.docs.map((doc) => {
        const i = doc.data(),
          proof = data.get('auditLog/' + i.confirmationId);
        const group = batches.get(i.confirmationId);
        const release = data.get('auditLog/release_' + doc.id);
        const refund = data.get('auditLog/refund_' + doc.id);
        const refundMarker = data.get('auditLog/' + i.refundConfirmationId);
        const payout = data.get('payouts/' + doc.id);
        const session = data.get('paymentSessions/' + i.paymentReference);
        const sent = data.get('auditLog/sent_' + doc.id);
        const row = {
          receiptRef: paymentReference(proof?.reference),
          refundRef: paymentReference(refund?.reference),
          disbursementId: sent?.disbursementId ?? '',
          id: doc.id,
          session: i.paymentReference ?? '',
          order: i.referenceId,
          payee: i.payeeId,
          reviewReason: i.serviceReviewId && i.reviewRequired ? String(i.serviceReviewReason ?? '') : '',
          rail: i.paymentMethod,
          amount: cents(i.amount),
          fee: cents(i.platformCommission),
          net: cents(i.providerPayout),
          received: '',
          released: '',
          returned: '',
          sent: '',
          state: 'review',
        };
        if (
          !balanced(i) ||
          !session || session.uid !== i.userId || session.paymentMethod !== i.paymentMethod ||
          i.id !== doc.id ||
          !validId(i.paymentReference) ||
          (i.reviewRequired && !row.reviewReason)
        )
          return row;
        if (i.cancelledAt && i.status === 'unpaid') return { ...row, state: 'cancelled' };
        if (i.status === 'unpaid' && !i.confirmationId && session.status === 'open') return { ...row, state: 'waiting' };
        if (
          session.status !== 'paid' || session.confirmationId !== i.confirmationId ||
          session.netAmountUsd !== proof?.amount || !receiptMatches(i, proof) ||
          !group ||
          group.sum !== cents(proof?.amount) ||
          group.count !== proof?.invoiceIds.length
        )
          return row;
        const received = proof?.at?.toDate().toISOString();
        if (!received) return row;
        if (i.status === 'escrow') return { ...row, received, state: row.reviewReason ? 'disputed' : 'held' };
        if (
          i.status === 'refunded' &&
          refund?.action === 'refund' &&
          refund.amount === i.amount &&
          refund.invoiceId === doc.id && refund.by === i.refundedBy &&
          refund.currency === 'USD' && refund.paymentMethod === i.paymentMethod &&
          row.refundRef && i.refundConfirmationId === 'offline_' + documentHash(row.refundRef) &&
          refundMarker?.action === 'reserve_refund_reference' && refundMarker.invoiceId === doc.id &&
          refundMarker.by === refund.by && refund.at
        )
          return { ...row, received, state: 'refunded', returned: refund.at.toDate().toISOString() };
        if (
          i.status !== 'paid' ||
          release?.action !== 'release' ||
          release.amount !== i.amount ||
          release.payout !== i.providerPayout ||
          !release.at ||
          payout?.amountUsd !== i.providerPayout ||
          payout.payeeId !== i.payeeId ||
          payout.platformCommission !== i.platformCommission
        )
          return row;
        const released = release.at.toDate().toISOString();
        if (payout.status === 'queued')
          return { ...row, received, released, state: row.net ? 'queued' : 'closed' };
        if (payout.status === 'sent' && payout.sentAt && payout.disbursementId &&
            payoutProofMatches(doc.id, payout, data.get('offlineDisbursements/' + payout.disbursementId),
              data.get('auditLog/offline_' + payout.disbursementId)) &&
            sent?.action==='payout_sent' && sent.invoiceId === doc.id && sent.disbursementId===payout.disbursementId &&
            sent.amountUsd===payout.amountUsd && sent.payeeId===payout.payeeId && sent.by===payout.sentBy)
          return { ...row, received, released, state: 'sent', sent: payout.sentAt.toDate().toISOString() };
        return row;
      });
}
export type OfflineRow = Awaited<ReturnType<typeof report>>[number];

export function registerOffline(app: Express) {
  app.post('/api/ledger/cancel-unpaid', async (req, res) => {
    const id = req.body?.invoiceId;
    if (!validId(id)) return res.sendStatus(400);
    try {
      const db = ledgerDb();
      if (!db) return res.sendStatus(503);
      const user = await requireUser(req);
      if (!user) return res.sendStatus(401);
      const isAdmin = await isLedgerAdmin(user);
      const ok = await db.runTransaction(async (tx) => {
        const first = (await tx.get(db.doc('invoices/' + id))).data();
        if (
          !first ||
          !rails.includes(first.paymentMethod) ||
          first.status !== 'unpaid' ||
          !validId(first.paymentReference) ||
          (first.userId !== user.uid && !isAdmin)
        )
          return false;
        if (first.cancelledAt) return true;
        const session = await tx.get(db.doc('paymentSessions/' + first.paymentReference));
        if (
          session.get('uid') !== first.userId ||
          session.get('status') !== 'open' ||
          session.get('paymentMethod') !== first.paymentMethod
        )
          return false;
        const invoices = await tx.get(
          db
            .collection('invoices')
            .where('paymentReference', '==', first.paymentReference)
            .where('userId', '==', first.userId),
        );
        const orders = [];
        for (const doc of invoices.docs) {
          const inv = doc.data();
          if (
            inv.status !== 'unpaid' ||
            inv.cancelledAt ||
            !validId(inv.referenceId) ||
            inv.paymentMethod !== first.paymentMethod
          )
            return false;
          const service = inv.billingType === 'service';
          const order = await tx.get(db.doc((service ? 'serviceTickets/' : 'bookings/') + inv.referenceId));
          if (
            order.get('userId') !== first.userId ||
            order.get('paymentReference') !== first.paymentReference ||
            order.get('status') !== 'pending'
          )
            return false;
          const locks = service
            ? []
            : (await tx.get(db.collection('inventoryLocks').where('bookingId', '==', inv.referenceId))).docs;
          orders.push({ doc, order, locks });
        }
        const at = FieldValue.serverTimestamp();
        for (const { doc, order, locks } of orders) {
          tx.update(doc.ref, { cancelledAt: at, updatedAt: at });
          tx.update(order.ref, { status: 'cancelled', updatedAt: at });
          for (const lock of locks) tx.delete(lock.ref);
        }
        tx.update(session.ref, { status: 'cancelled', cancelledAt: at });
        tx.create(db.doc('auditLog/cancel_' + first.paymentReference), {
          action: 'cancel_unpaid',
          by: user.uid,
          at,
          invoiceIds: invoices.docs.map((d) => d.id),
        });
        return true;
      });
      return ok ? res.json({ cancelled: true }) : res.sendStatus(409);
    } catch {
      return res.sendStatus(503);
    }
  });
  app.post('/api/ledger/stay-visit', async (req,res) => {
    const {bookingId:id,action}=req.body??{};
    if(!validId(id)||!['arrival','departure'].includes(action))return res.sendStatus(400);
    try {
      const db=ledgerDb();
      if(!db)return res.sendStatus(503);
      const user=await requireUser(req);
      if(!user)return res.sendStatus(401);
      const admin=await isLedgerAdmin(user);
      const ok=await db.runTransaction(async tx=>{
        const b=await tx.get(db.doc('bookings/'+id));
        if(!b.exists||b.get('directOrderId')||b.get('userId')===user.uid||
          !validId(b.get('stayId'))||!['escrow','active'].includes(b.get('status'))||
          b.get('calendarDecision')==='unavailable'||![...rails,'card','apple_pay'].includes(b.get('paymentMethod')))return false;
        const property=await tx.get(db.doc('properties/'+b.get('stayId')));
        const listing=property.exists?property:await tx.get(db.doc('stays/'+b.get('stayId')));
        if(!listing.exists||listing.get('ownerId')!==b.get('stayOwnerId')||
          !(listing.get('ownerId')===user.uid||(admin&&listing.get('managedByTeam')===true)))return false;
        const field=action==='arrival'?'arrivedAt':'departedAt';
        if(b.get(field))return true;
        const range=stayRange(b.get('checkInDate'),b.get('durationMonths'),b.get('durationUnit')??'months');
        const today=new Intl.DateTimeFormat('sv-SE',{timeZone:listing.get('destinationId')==='phuket'?'Asia/Bangkok':'UTC'}).format(new Date());
        if(!range||(action==='arrival'?(today<range.start||today>=range.end):!b.get('arrivedAt')))return false;
        const invoices = await tx.get(db.collection('invoices').where('referenceId', '==', id));
        const paid = invoices.docs.filter(
          (d) =>
            d.get('paymentReference') === b.get('paymentReference') &&
            d.get('status') === 'escrow' &&
            d.get('userId') === b.get('userId') &&
            d.get('payeeId') === b.get('stayOwnerId') && cents(d.get('amount')) === cents(b.get('totalAmount')) &&
            d.get('billingType') === 'rental' &&
            d.get('paymentMethod') === b.get('paymentMethod') &&
            (rails.includes(b.get('paymentMethod')) ? d.get('confirmationId') : d.get('settledVia') === 'stripe') &&
            !d.get('refundStartedAt') && !d.get('reviewRequired'),
        );
        if (paid.length !== 1) return false;
        const at=FieldValue.serverTimestamp();
        tx.update(b.ref,{[field]:at,updatedAt:at});
        tx.create(db.doc('auditLog/stay_'+action+'_'+id),{action:'stay_'+action,by:user.uid,at,bookingId:id});
        return true;
      });
      if(!ok)return res.sendStatus(409);
      return res.json({ok:true});
    }catch{return res.sendStatus(500)}
  });

  app.post('/api/ledger/complete-stay', async (req, res) => {
    const id = req.body?.bookingId;
    if (!validId(id)) return res.sendStatus(400);
    try {
      const db = ledgerDb();
      if (!db) return res.sendStatus(503);
      const user = await requireUser(req);
      if (!user) return res.sendStatus(401);
      const ok = await db.runTransaction(async (tx) => {
        const b = await tx.get(db.doc('bookings/' + id));
        if (
          !b.exists ||
          ![...rails, 'card', 'apple_pay'].includes(b.get('paymentMethod')) ||
          b.get('stayOwnerId') !== user.uid ||
          b.get('userId') === user.uid
        )
          return false;
        if (b.get('status') === 'completed' && b.get('fulfilledBy') === user.uid) return true;
        if (b.get('arrivedAt') && !b.get('departedAt')) return false;
        if (!['escrow', 'active'].includes(b.get('status'))) return false;
        const invoices = await tx.get(db.collection('invoices').where('referenceId', '==', id));
        const paid = invoices.docs.filter(
          (d) =>
            d.get('paymentReference') === b.get('paymentReference') &&
            d.get('status') === 'escrow' &&
            d.get('userId') === b.get('userId') &&
            d.get('payeeId') === user.uid &&
            d.get('billingType') === 'rental' &&
            d.get('paymentMethod') === b.get('paymentMethod') &&
            (rails.includes(b.get('paymentMethod')) ? d.get('confirmationId') : d.get('settledVia') === 'stripe') &&
            !d.get('refundStartedAt') && !d.get('reviewRequired'),
        );
        if (paid.length !== 1) return false;
        const at = FieldValue.serverTimestamp();
        tx.update(b.ref, { status: 'completed', fulfilledBy: user.uid, fulfilledAt: at, updatedAt: at });
        tx.create(db.doc('auditLog/stay_' + id), {
          action: 'stay_completed',
          by: user.uid,
          at,
          invoiceId: paid[0].id,
        });
        return true;
      });
      return ok ? res.json({ completed: true }) : res.sendStatus(409);
    } catch {
      return res.sendStatus(503);
    }
  });

  async function admin(req: Request, res: Response, run: (db: Firestore, uid: string) => Promise<unknown>) {
    res.set('Cache-Control', 'private, no-store');
    try {
      const db = ledgerDb();
      if (!db) return res.sendStatus(503);
      const user = await requireUser(req);
      if (!user) return res.sendStatus(401);
      if (!(await isLedgerAdmin(user))) return res.sendStatus(403);
      const result = await run(db, user.uid);
      return result ? res.json(result) : res.sendStatus(409);
    } catch {
      return res.sendStatus(503);
    }
  }
  app.get('/api/ledger/offline-report', (req, res) => admin(req, res, report));
  app.post('/api/ledger/record-payout', (req, res) =>
    admin(req, res, async (db, uid) => {
      const { invoiceId, amountUsd, currency, reference, payeeId } = req.body ?? {};
      const id = documentHash(reference);
      if (
        !validId(invoiceId) ||
        !validId(payeeId) ||
        cents(amountUsd) <= 0 ||
        currency !== 'USD' ||
        !id
      )
        return null;
      return db.runTransaction(async (tx) => {
        const [inv, payout, record, release, otherUse] = await tx.getAll(
          db.doc('invoices/' + invoiceId),
          db.doc('payouts/' + invoiceId),
          db.doc('offlineDisbursements/' + id),
          db.doc('auditLog/release_' + invoiceId),
          db.doc('auditLog/offline_' + id),
        );
        const i = inv.data(),
          p = payout.data();
        const session = validId(i?.paymentReference) ? (await tx.get(db.doc('paymentSessions/' + i.paymentReference))).data() : undefined;
        if (session?.status !== 'paid' || session.confirmationId !== i?.confirmationId) return null;
        if (
          !i ||
          !p ||
          !rails.includes(i.paymentMethod) ||
          i.status !== 'paid' ||
          i.reviewRequired ||
          !balanced(i) ||
          !session || session.uid !== i.userId || session.paymentMethod !== i.paymentMethod ||
          i.id !== invoiceId ||
          !validId(i.confirmationId) ||
          i.payeeId !== payeeId ||
          p.payeeId !== payeeId ||
          p.invoiceId !== invoiceId ||
          p.amountUsd !== amountUsd ||
          i.providerPayout !== amountUsd ||
          p.platformCommission !== i.platformCommission ||
          release.get('action') !== 'release' ||
          release.get('amount') !== i.amount ||
          release.get('payout') !== amountUsd ||
          uid === payeeId
        )
          return null;
        if (!receiptMatches(i, (await tx.get(db.doc('auditLog/' + i.confirmationId))).data())) return null;
        if (record.exists)
          return payoutProofMatches(invoiceId, p, record.data(), otherUse.data()) &&
            p.status === 'sent' && p.disbursementId === id
            ? { duplicate: true }
            : null;
        if (p.status !== 'queued' || otherUse.exists) return null;
        const at = FieldValue.serverTimestamp();
        tx.create(otherUse.ref, { action: 'reserve_payout_reference', invoiceId, at, by: uid });
        tx.create(record.ref, {
          invoiceId,
          payeeId,
          amountUsd,
          currency,
          reference: paymentReference(reference),
          at,
          by: uid,
        });
        tx.update(payout.ref, { status: 'sent', sentAt: at, disbursementId: id, sentBy: uid });
        tx.create(db.doc('auditLog/sent_' + invoiceId), {
          action: 'payout_sent',
          invoiceId,
          payeeId,
          amountUsd,
          disbursementId: id,
          by: uid,
          at,
        });
        tx.set(db.doc('users/' + payeeId + '/notifications/sent_' + invoiceId), {
          id: 'sent_' + invoiceId,
          kind: 'payout_sent',
          titleRu: 'Выплата зарегистрирована',
          titleEn: 'Payout recorded',
          referenceId: i.referenceId,
          createdAt: at,
          read: false,
        });
        return { duplicate: false };
      });
    }),
  );
}
