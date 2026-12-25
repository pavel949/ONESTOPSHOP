import {registerCancelBundleItem} from './cancelBundleItem';
import {destinationDay} from '../src/domain/destinationClock';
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
    cents(i.amount) === cents(i.providerPayout) + cents(i.platformCommission) + (i.partialRefundUsd===undefined?0:cents(i.partialRefundUsd))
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

// Original invoice gross stays unchanged. Each component of an approved credit
// must either reduce the supplier liability or reverse accrued commission.
function adjustmentValid(
  i: DocumentData,
  release: DocumentData | undefined,
  credit?: DocumentData,
  marker?: DocumentData,
) {
  if (i.partialRefundUsd === undefined)
    return !credit && !i.partialRefundId && release?.payout === i.providerPayout;
  const amount = cents(i.partialRefundUsd),
    fee = cents(i.platformCommission),
    net = cents(i.providerPayout);
  return (
    !!credit &&
    !!release &&
    amount > 0 &&
    (amount < cents(i.amount) || (amount === cents(i.amount) && credit.postPayout === true)) &&
    net >= 0 &&
    fee >= 0 &&
    credit.action === 'partial_refund' &&
    credit.invoiceId === i.id &&
    credit.currency === 'USD' &&
    credit.amountUsd === i.partialRefundUsd &&
    credit.net === net &&
    credit.fee === fee &&
    credit.originalNet === cents(release.payout) &&
    credit.originalFee === cents(i.amount) - credit.originalNet &&
    credit.originalNet >= net &&
    credit.originalFee >= fee &&
    !!credit.at?.toMillis?.() &&
    !!documentHash(credit.reference) &&
    i.partialRefundId === 'offline_' + documentHash(credit.reference) &&
    marker?.action === 'reserve_partial_reference' &&
    marker.invoiceId === i.id &&
    marker.by === credit.by &&
    !!credit.by &&
    credit.by !== i.payeeId &&
    credit.by !== i.userId
  );
}

function slotClear(i:DocumentData,slot?:DocumentData){
  if(i.slotReservationId===undefined)return true;
  return validId(i.slotReservationId)&&slot?.invoiceId===i.id&&['completed','resolved'].includes(slot.status);
}

async function slotPayoutAllowed(db:Firestore,tx:Transaction,i:DocumentData){
  return slotClear(i,validId(i.slotReservationId)?(await tx.get(db.doc('slotReservations/'+i.slotReservationId))).data():undefined);
}

// Serialize adjustments to one invoice within this process, never cache a response.
// Each actor and version is rechecked in Firestore across all server instances.
const adjustments=new Map<string,Promise<void>>();
async function serializeAdjustment<T>(key:string,work:()=>Promise<T>){
  const result=(adjustments.get(key)??Promise.resolve()).then(work);
  const tail=result.then(()=>{},()=>{});
  adjustments.set(key,tail);
  try{return await result}
  finally{if(adjustments.get(key)===tail)adjustments.delete(key)}
}
function registerAdjustments(app: Express) {
  app.post('/api/ledger/adjust-payout', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    const { invoiceId, action, version, reason, amountUsd, feeReductionUsd, reference, currency } = req.body ?? {};
    if (
      !validId(invoiceId) ||
      !['hold', 'resume', 'partial','recover'].includes(action) ||
      !Number.isSafeInteger(version) ||
      version < 0 ||
      typeof reason !== 'string' ||
      reason.trim().length < 5 ||
      reason.length > 500
    )
      return res.sendStatus(400);
    const post=action==='recover';
    const partial = action === 'partial'||post;
    const recoveryHash=documentHash(req.body?.supplierReference);
    if(post&&(!recoveryHash||recoveryHash===documentHash(reference)||cents(req.body?.supplierAmountUsd)<=0||cents(req.body?.supplierAmountUsd)!==cents(amountUsd)-cents(feeReductionUsd)))return res.sendStatus(400);
    const hash = documentHash(reference);
    if (partial && (!hash || currency !== 'USD' || cents(amountUsd) <= 0 || cents(feeReductionUsd) < 0))
      return res.sendStatus(400);
    try {
      const db = ledgerDb();
      if (!db) return res.sendStatus(503);
      const user = await requireUser(req);
      if (!user) return res.sendStatus(401);
      const result = await serializeAdjustment(invoiceId,()=>db.runTransaction(async (tx) => {
        const [invoice, payout, release, credit, previous] = await tx.getAll(
          db.doc('invoices/' + invoiceId),
          db.doc('payouts/' + invoiceId),
          db.doc('auditLog/release_' + invoiceId),
          db.doc('auditLog/partial_' + invoiceId),
          db.doc('auditLog/payoutChange_' + invoiceId + '_' + (version + 1)),
        );
        const i = invoice.data(),
          p = payout.data();
        if (
          !i ||
          !p ||
          i.id !== invoiceId ||
          i.status !== 'paid' ||
          !rails.includes(i.paymentMethod) ||
          !validId(i.payeeId) ||
          !validId(i.userId) ||
          !validId(i.confirmationId) ||
          !validId(i.paymentReference)
        )
          return null;
        const party = user.uid === i.userId || user.uid === i.payeeId;
        if (party ? action !== 'hold' : !(await isLedgerAdmin(user, tx))) return { forbidden: true };
        const change = {
          invoiceId,
          action,
          by: user.uid,
          version: version + 1,
          reason: reason.trim(),
          ...(partial ? { amountUsd, feeReductionUsd, hash } : {}),
          ...(post?{postPayout:true,recoveryHash}:{}),
        };
        if (previous.exists)
          return Object.entries(change).every(([k, v]) => previous.get(k) === v) ? { duplicate: true } : null;
        if (
          (i.payoutVersion ?? 0) !== version ||
          i.reviewRequired ||
          i.refundStartedAt ||
          p.status !== (post?'sent':'queued') ||
          p.invoiceId !== invoiceId ||
          p.payeeId !== i.payeeId ||
          p.amountUsd !== i.providerPayout ||
          p.platformCommission !== i.platformCommission ||
          p.amountUsd <= 0 ||
          release.get('action') !== 'release' ||
          release.get('amount') !== i.amount ||
          !balanced(i) ||
          (action === 'hold'||post ? i.payoutBlocked : !i.payoutBlocked)
        )
          return null;
        const [session, receipt] = await tx.getAll(
          db.doc('paymentSessions/' + i.paymentReference),
          db.doc('auditLog/' + i.confirmationId),
        );
        const marker = validId(i.partialRefundId)
          ? await tx.get(db.doc('auditLog/' + i.partialRefundId))
          : undefined;
        if (
          session.get('status') !== 'paid' ||
          session.get('confirmationId') !== i.confirmationId ||
          session.get('uid') !== i.userId ||
          session.get('reviewRequired') ||
          !receiptMatches(i, receipt.data()) ||
          !adjustmentValid(i, release.data(), credit.data(), marker?.data())
        )
          return null;
        const at = FieldValue.serverTimestamp();
        const update: DocumentData = {
          payoutVersion: version + 1,
          payoutBlocked: action !== 'resume'&&!post,
          updatedAt: at,
        };
        if (partial) {
          if (credit.exists || (post?cents(amountUsd)>cents(i.amount):cents(amountUsd) >= cents(i.amount)) || cents(feeReductionUsd) > cents(amountUsd))
            return null;
          const originalFee = cents(i.platformCommission),
            originalNet = cents(i.providerPayout);
          const fee = originalFee - cents(feeReductionUsd),
            net = originalNet - (cents(amountUsd) - cents(feeReductionUsd));
          if (
            fee < 0 ||
            (post ? net<0 : net<=0) ||
            !Number.isSafeInteger(net + fee + cents(amountUsd)) ||
            net + fee + cents(amountUsd) !== cents(i.amount)
          )
            return null;
          const ref = db.doc('auditLog/offline_' + hash);
          if ((await tx.get(ref)).exists) return null;
          if(post){
            if(!validId(p.disbursementId)||!p.sentAt)return null;
            const [proof,marker,sent,recovery]=await tx.getAll(db.doc('offlineDisbursements/'+p.disbursementId),db.doc('auditLog/offline_'+p.disbursementId),db.doc('auditLog/sent_'+invoiceId),db.doc('auditLog/offline_'+recoveryHash));
            if(recovery.exists||!payoutProofMatches(invoiceId,p,proof.data(),marker.data())||sent.get('invoiceId')!==invoiceId||sent.get('disbursementId')!==p.disbursementId||
              sent.get('action')!=='payout_sent'||sent.get('amountUsd')!==p.amountUsd||sent.get('payeeId')!==p.payeeId||sent.get('by')!==p.sentBy)return null;
            tx.create(recovery.ref,{invoiceId,action:'supplier_recovery',amountCents:originalNet-net,reference:paymentReference(req.body.supplierReference),currency:'USD',by:user.uid,at});
            update.recoveryId=recovery.id;
          }
          tx.create(ref, { invoiceId, action: 'reserve_partial_reference', by: user.uid, at });
          tx.create(credit.ref, {
            ...change,
            action: 'partial_refund',
            reference: paymentReference(reference),
            currency,
            originalFee,
            originalNet,
            net,
            fee,
            at,
          });
          if(!post)tx.update(payout.ref, { amountUsd: net / 100, platformCommission: fee / 100, partialRefundId: ref.id });
          Object.assign(update, {
            partialRefundUsd: amountUsd,
            partialRefundId: ref.id,
            platformCommission: fee / 100,
            providerPayout: net / 100,
            partialRefundAt: at,
          });
        }
        tx.create(previous.ref, { ...change, at });
        tx.update(invoice.ref, update);
        const title = partial
          ? ['Частичный возврат зарегистрирован', 'Partial refund recorded']
          : action === 'hold'
            ? ['Выплата приостановлена', 'Payout on hold']
            : ['Выплата снова в очереди', 'Payout returned to queue'];
        for (const uid of new Set([i.userId, i.payeeId]))
          tx.create(db.doc('users/' + uid + '/notifications/' + previous.id), {
            id: previous.id,
            kind: 'payout_change',
            titleRu: title[0],
            titleEn: title[1],
            referenceId: i.referenceId,
            createdAt: at,
            read: false,
          });
        return { duplicate: false };
      }));
      if (!result) return res.sendStatus(409);
      if ('forbidden' in result) return res.sendStatus(403);
      return res.json(result);
    } catch {
      return res.sendStatus(503);
    }
  });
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
          if(validId(i.slotReservationId))refs.add('slotReservations/'+i.slotReservationId);
          if(i.payoutVersion)refs.add('auditLog/payoutChange_'+doc.id+'_'+i.payoutVersion);
          if(validId(i.recoveryId))refs.add('auditLog/'+i.recoveryId);
          if(i.partialRefundUsd!==undefined){
            refs.add('auditLog/partial_'+doc.id);
            if(validId(i.partialRefundId))refs.add('auditLog/'+i.partialRefundId);
          }
          refs.add('auditLog/sent_' + doc.id);
          refs.add('auditLog/retained_' + doc.id);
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
        const credit=data.get('auditLog/partial_'+doc.id);
        const change=data.get('auditLog/payoutChange_'+doc.id+'_'+i.payoutVersion);
        const recovery=data.get('auditLog/'+i.recoveryId);
        const post=credit?.postPayout===true;
        const slotBlocked=payout?.status==='queued'&&!slotClear(i,data.get('slotReservations/'+i.slotReservationId));
        const row = {
          slotBlocked,
          recoveryAmount:0,
          recoveryRef:'',
          payoutVersion:i.payoutVersion??0,
          payoutBlocked:i.payoutBlocked===true||slotBlocked,
          payoutReason:slotBlocked?'Ожидаем решение по бронированию времени':i.payoutBlocked?change?.reason??'':'',
          refundAmount:undefined as number|undefined,
          originalFee:undefined as number|undefined,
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
          // Baht total quoted to the guest for the whole payment.
          ...(session?.thbAmount > 0 ? { quotedThb: Number(session!.thbAmount) } : {}),
          fee: cents(i.platformCommission),
          net: cents(i.providerPayout),
          received: '',
          released: '',
          returned: '',
          sent: '',
          retained: 0,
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
          !adjustmentValid(i,release,credit,data.get('auditLog/'+i.partialRefundId)) ||
          (i.payoutVersion && (!change || change.invoiceId!==i.id || (!['resume','recover'].includes(change.action))!==(i.payoutBlocked===true))) ||
          !release.at ||
          !payout || payout.payeeId!==i.payeeId ||
          (post ? (payout.status!=='sent'||credit?.originalNet!==cents(payout.amountUsd)||credit?.originalFee!==cents(payout.platformCommission)||
            !recovery || recovery.action!=='supplier_recovery'||recovery.currency!=='USD'||recovery.by!==credit.by||
            recovery.invoiceId!==i.id||recovery.amountCents!==credit.originalNet-credit.net||recovery.amountCents<=0||
            i.recoveryId!=='offline_'+credit.recoveryHash||documentHash(recovery.reference)!==credit.recoveryHash||
            recovery.at?.toMillis?.()!==credit.at?.toMillis?.())
          : (i.recoveryId||payout.amountUsd!==i.providerPayout||payout.platformCommission!==i.platformCommission))
        )
          return row;
        const released = release.at.toDate().toISOString();
        if(post&&recovery)Object.assign(row,{recoveryAmount:recovery.amountCents,recoveryRef:recovery.reference});
        if(credit)Object.assign(row,{originalFee:credit.originalFee,refundAmount:cents(i.partialRefundUsd),returned:credit.at.toDate().toISOString(),refundRef:credit.reference});
        if (payout.status === 'queued')
          return { ...row, received, released, state: row.net ? 'queued' : 'closed' };
        // Company listing: nobody to pay, the supplier share stays with the company.
        const kept = data.get('auditLog/retained_' + doc.id);
        if (payout.status === 'retained' && kept?.action === 'payout_retained' && kept.invoiceId === doc.id &&
            kept.amountUsd === payout.amountUsd && kept.payeeId === payout.payeeId && kept.by === payout.retainedBy && kept.by === i.payeeId)
          return { ...row, received, released, retained: row.net, state: 'closed' };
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
  registerAdjustments(app);
  registerCancelBundleItem(app);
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
        const today=destinationDay(listing.get('destinationId'));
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
        if (b.get('calendarDecision')==='unavailable'||(b.get('arrivedAt') && !b.get('departedAt'))) return false;
        if(b.get('durationUnit')==='days'&&b.get('stayId')){
          const property=await tx.get(db.doc('properties/'+b.get('stayId')));
          if(property.exists){
            const range=stayRange(b.get('checkInDate'),b.get('durationMonths'),'days');
            const today=destinationDay(property.get('destinationId'));
            if(!range||today<range.start||(!b.get('departedAt')&&today<range.end)||property.get('ownerId')!==user.uid)return false;
          }
        }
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
        if (paid.length !== 1 || cents(paid[0].get('amount'))!==cents(b.get('totalAmount'))) return false;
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
          i.payoutBlocked || i.refundStartedAt || session.reviewRequired ||
          (i.payoutVersion??0)!==(req.body?.version??0) ||
          !adjustmentValid(i,release.data(),(await tx.get(db.doc('auditLog/partial_'+invoiceId))).data(),
            validId(i.partialRefundId)?(await tx.get(db.doc('auditLog/'+i.partialRefundId))).data():undefined) ||
          uid === payeeId
        )
          return null;
        if (!receiptMatches(i, (await tx.get(db.doc('auditLog/' + i.confirmationId))).data())) return null;
        if (record.exists)
          return payoutProofMatches(invoiceId, p, record.data(), otherUse.data()) &&
            p.status === 'sent' && p.disbursementId === id
            ? { duplicate: true }
            : null;
        if (p.status !== 'queued' || otherUse.exists || !(await slotPayoutAllowed(db,tx,i))) return null;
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
        tx.update(inv.ref,{payoutSentAt:at,updatedAt:at});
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
