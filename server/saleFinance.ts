import {SaleConflict,transitionSale,checkSaleEntries} from './saleTransition';
import {destinationDay} from '../src/domain/destinationClock';
import { createHash } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { FieldValue, type DocumentData, type Firestore, type Transaction } from 'firebase-admin/firestore';
import { paymentReference } from '../src/domain/paymentReference';
import { saleCommissionUsd, type SaleFinanceReport, type SaleFinanceRow } from '../src/domain/saleFinance';
import { isDemoDocument } from '../src/data/seedPaths';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';

class Rejected extends Error {
  constructor(readonly status: number) {
    super();
  }
}
const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const iso = (v: any): string => v?.toDate?.().toISOString() || '';
// Same namespace as offline invoice receipts, refunds and payouts. A bank entry is consumed once.
function proofPath(reference: string) {
  return 'auditLog/offline_' + createHash('sha256').update(reference.replace(/ /g, '')).digest('hex');
}
function matchesDeal(row: DocumentData, deal?: DocumentData) {
  return (
    !!deal &&
    deal.stage === 'closed' &&
    deal.id === row.dealId &&
    ['buy_new', 'buy_resale', 'buy_assignment'].includes(deal.dealMode) &&
    deal.dealMode === row.dealMode &&
    deal.ownerId === row.ownerId &&
    deal.userId === row.userId &&
    deal.projectId === row.projectId &&
    deal.destinationId === row.destinationId &&
    (deal.saleUnitId ?? deal.unitId ?? null) === row.unitId &&
    deal.agreedPriceUsd === row.agreedPriceUsd
  );
}
function verified(row: DocumentData, proof: DocumentData | undefined, reverse = false) {
  const prefix = reverse ? 'sale_reverse' : 'sale_receive';
  const at = reverse ? row.reversedAt : row.receivedAt;
  const reference = reverse ? row.reversalReference : row.reference;
  return (
    proof?.action === prefix &&
    proof.dealId === row.dealId &&
    proof.reference === reference &&
    paymentReference(reference) === reference &&
    proof.by === (reverse ? row.reversedBy : row.receivedBy) &&
    !!proof.by &&
    !!iso(at) &&
    iso(proof.at) === iso(at) &&
    proof.currency === 'USD' &&
    proof.commissionUsd === row.commissionUsd &&
    proof.agreedPriceUsd === row.agreedPriceUsd &&
    proof.rateBps === row.rateBps &&
    (!reverse || proof.reason === row.reason)
  );
}

async function record(db: Firestore, tx: Transaction, uid: string, input: DocumentData) {
  const { action, dealId, agreedPriceUsd, rateBps, commissionUsd } = input;
  const reference = paymentReference(input.reference);
  if (!validId(dealId) || !reference || !['receive', 'reverse'].includes(action)) throw new Rejected(400);
  const [dealDoc, entry, proof] = await tx.getAll(
    db.doc('deals/' + dealId),
    db.doc('saleCommissions/' + dealId),
    db.doc(proofPath(reference)),
  );
  const deal = dealDoc.data(),
    current = entry.data();
  const at = FieldValue.serverTimestamp();
  const marker = { dealId, by: uid, at, reference, currency: 'USD' };
  if (action === 'receive') {
    if (!commissionUsd || saleCommissionUsd(agreedPriceUsd, rateBps) !== commissionUsd)
      throw new Rejected(400);
    if (
      !deal ||
      !validId(deal.projectId) ||
      !validId(deal.ownerId) ||
      !validId(deal.userId) ||
      !validId(deal.destinationId) ||
      isDemoDocument('properties', deal.projectId)
    )
      throw new Rejected(409);
    const { projectId, projectTitle, dealMode, ownerId, userId, destinationId } = deal;
    const data = {
      dealId,
      projectId,
      projectTitle,
      dealMode,
      ownerId,
      userId,
      destinationId,
      unitId: deal.saleUnitId ?? deal.unitId ?? null,
      agreedPriceUsd,
      commissionUsd,
      rateBps,
      currency: 'USD',
      reference,
      receivedAt: at,
      receivedBy: uid,
      status: 'received',
    };
    if (!matchesDeal(data, deal)) throw new Rejected(409);
    if (current) {
      if (
        current.status === 'received' &&
        matchesDeal(current, deal) &&
        current.rateBps === rateBps &&
        current.commissionUsd === commissionUsd &&
        verified(current, proof.data())
      )
        return;
      throw new Rejected(409);
    }
    await checkSaleEntries(tx, dealDoc.ref, 'closed', agreedPriceUsd, destinationDay(destinationId));
    const project = (await tx.get(db.doc('properties/' + projectId))).data();
    if (proof.exists || project?.ownerId !== ownerId || project.destinationId !== destinationId)
      throw new Rejected(409);
    tx.create(entry.ref, data);
    tx.create(proof.ref, { ...marker, action: 'sale_receive', agreedPriceUsd, commissionUsd, rateBps });
    return;
  }
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < 5 || reason.length > 240) throw new Rejected(400);
  if (
    !current ||
    current.dealId !== dealId ||
    !verified(current, (await tx.get(db.doc(proofPath(current.reference)))).data())
  )
    throw new Rejected(409);
  if (current.status === 'reversed' && current.reason === reason && verified(current, proof.data(), true))
    return;
  if (current.status !== 'received' || proof.exists) throw new Rejected(409);
  tx.create(proof.ref, {
    ...marker,
    action: 'sale_reverse',
    reason,
    commissionUsd: current.commissionUsd,
    agreedPriceUsd: current.agreedPriceUsd,
    rateBps: current.rateBps,
  });
  tx.update(entry.ref, {
    status: 'reversed',
    reversalReference: reference,
    reversedAt: at,
    reversedBy: uid,
    reason,
  });
}

export async function readSaleRows(db: Firestore, tx: Transaction, metadata?: Map<string, DocumentData>): Promise<SaleFinanceReport> {
  const entries = await tx.get(db.collection('saleCommissions'));
  const rows: SaleFinanceRow[] = [];
  let received = 0,
    reversed = 0,
    reviewCount = 0;
  for (let i = 0; i < entries.size; i += 100) {
    const batch = entries.docs.slice(i, i + 100);
    const refs = batch.flatMap((d) => {
      const r = d.data();
      return [
        db.doc('deals/' + d.id),
        db.doc(proofPath(r.reference)),
        ...(r.status === 'reversed' ? [db.doc(proofPath(r.reversalReference))] : []),
      ];
    });
    const docs = new Map((await tx.getAll(...refs)).map((d) => [d.ref.path, d.data()]));
    for (const entry of batch) {
      const r = entry.data();
      metadata?.set(entry.id, r);
      const { projectId, projectTitle, dealMode, agreedPriceUsd, rateBps, commissionUsd, status, reference } =
        r;
      const needsReview =
        r.dealId !== entry.id ||
        !matchesDeal(r, docs.get('deals/' + entry.id)) ||
        r.currency !== 'USD' ||
        !commissionUsd ||
        commissionUsd !== saleCommissionUsd(agreedPriceUsd, rateBps) ||
        !verified(r, docs.get(proofPath(reference))) ||
        (status === 'reversed'
          ? !verified(r, docs.get(proofPath(r.reversalReference)), true)
          : status !== 'received' || !!r.reversalReference);
      if (needsReview) reviewCount++;
      else {
        received += Math.round(commissionUsd * 100);
        if (status === 'reversed') reversed += Math.round(commissionUsd * 100);
      }
      rows.push({
        dealId: entry.id,
        projectId,
        projectTitle,
        dealMode,
        agreedPriceUsd,
        rateBps,
        commissionUsd,
        status,
        reference,
        receivedAt: iso(r.receivedAt),
        needsReview,
        ...(status === 'reversed'
          ? { reversalReference: r.reversalReference, reversedAt: iso(r.reversedAt) }
          : {}),
      });
    }
  }
  if (!Number.isSafeInteger(received)) throw new Rejected(409);
  rows.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return {
    rows,
    receivedUsd: received / 100,
    reversedUsd: reversed / 100,
    netUsd: (received - reversed) / 100,
    reviewCount,
  };
}

export function registerSaleFinance(app: Express) {
  const handler = async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    try {
      const db = ledgerDb();
      if (!db) throw new Rejected(503);
      const user = await requireUser(req);
      if (!user) throw new Rejected(401);
      const result = await db.runTransaction(async (tx) => {
        if (!(await isLedgerAdmin(user, tx))) throw new Rejected(403);
        if (req.method !== 'POST') return readSaleRows(db, tx);
        if (req.body?.action === 'transition') return transitionSale(db, tx, user.uid, req.body);
        await record(db, tx, user.uid, req.body ?? {});
        return { ok: true };
      });
      return res.json(result);
    } catch (e) {
      if (e instanceof SaleConflict) return res.status(409).json({error:e.message});
      return res
        .status(e instanceof Rejected ? e.status : 503)
        .json({ error: 'Sale finance request rejected' });
    }
  };
  app.route('/api/admin/sale-finance').get(handler).post(handler);
}
