import {
  SaleConflict,
  inquiryStatus,
  transitionSale,
  checkSaleEntries,
} from './saleTransition';
import { destinationDay } from '../src/domain/destinationClock';
import { createHash } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import {
  FieldValue,
  type DocumentData,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { paymentReference } from '../src/domain/paymentReference';
import {
  saleCommissionUsd,
  type SaleFinanceReport,
  type SaleFinanceRow,
} from '../src/domain/saleFinance';
import { isDemoDocument } from '../src/data/seedPaths';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';

class Rejected extends Error {
  constructor(readonly status: number) {
    super();
  }
}
const validId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
const iso = (v: any): string => v?.toDate?.().toISOString() || '';
// Same namespace as offline invoice receipts, refunds and payouts. A bank entry is consumed once.
function proofPath(reference: string) {
  return (
    'auditLog/offline_' +
    createHash('sha256').update(reference.replace(/ /g, '')).digest('hex')
  );
}
function matchesDeal(row: DocumentData, deal?: DocumentData) {
  return (
    !!deal &&
    (deal.stage === 'closed' ||
      (deal.stage === 'lost' &&
        deal.saleCancelled === true &&
        row.status === 'reversed')) &&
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
function verified(
  row: DocumentData,
  proof: DocumentData | undefined,
  reverse = false,
) {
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

async function record(
  db: Firestore,
  tx: Transaction,
  uid: string,
  input: DocumentData,
) {
  const { action, dealId, agreedPriceUsd, rateBps, commissionUsd } = input;
  const reference = paymentReference(input.reference);
  if (
    !validId(dealId) ||
    !reference ||
    !['receive', 'reverse'].includes(action)
  )
    throw new Rejected(400);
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
    if (
      !commissionUsd ||
      saleCommissionUsd(agreedPriceUsd, rateBps) !== commissionUsd
    )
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
    const {
      projectId,
      projectTitle,
      dealMode,
      ownerId,
      userId,
      destinationId,
    } = deal;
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
    await checkSaleEntries(
      tx,
      dealDoc.ref,
      'closed',
      agreedPriceUsd,
      destinationDay(destinationId),
    );
    const project = (await tx.get(db.doc('properties/' + projectId))).data();
    if (
      proof.exists ||
      project?.ownerId !== ownerId ||
      project.destinationId !== destinationId
    )
      throw new Rejected(409);
    tx.create(entry.ref, data);
    tx.create(proof.ref, {
      ...marker,
      action: 'sale_receive',
      agreedPriceUsd,
      commissionUsd,
      rateBps,
    });
    return;
  }
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length < 5 || reason.length > 240) throw new Rejected(400);
  if (
    !current ||
    current.dealId !== dealId ||
    !verified(
      current,
      (await tx.get(db.doc(proofPath(current.reference)))).data(),
    )
  )
    throw new Rejected(409);
  if (
    current.status === 'reversed' &&
    current.reason === reason &&
    verified(current, proof.data(), true)
  )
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

export async function readSaleRows(
  db: Firestore,
  tx: Transaction,
  metadata?: Map<string, DocumentData>,
): Promise<SaleFinanceReport> {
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
        ...(r.status === 'reversed'
          ? [db.doc(proofPath(r.reversalReference))]
          : []),
      ];
    });
    const docs = new Map(
      (await tx.getAll(...refs)).map((d) => [d.ref.path, d.data()]),
    );
    for (const entry of batch) {
      const r = entry.data();
      metadata?.set(entry.id, r);
      const {
        projectId,
        projectTitle,
        dealMode,
        agreedPriceUsd,
        rateBps,
        commissionUsd,
        status,
        reference,
      } = r;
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
          ? {
              reversalReference: r.reversalReference,
              reversedAt: iso(r.reversedAt),
            }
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
        if (['cancelPreview', 'cancelSale'].includes(req.body?.action))
          return cancelSale(db, tx, user.uid, req.body);
        if (req.body?.action === 'transition')
          return transitionSale(db, tx, user.uid, req.body);
        await record(db, tx, user.uid, req.body ?? {});
        return { ok: true };
      });
      return res.json(result);
    } catch (e) {
      if (e instanceof SaleConflict)
        return res.status(409).json({ error: e.message });
      return res
        .status(e instanceof Rejected ? e.status : 503)
        .json({ error: 'Sale finance request rejected' });
    }
  };
  app.route('/api/admin/sale-finance').get(handler).post(handler);
}

// The buyer pays the developer directly. Evidence here never adds to platform cash.
async function cancelSale(
  db: Firestore,
  tx: Transaction,
  uid: string,
  input: DocumentData,
) {
  const { dealId, action } = input;
  if (!validId(dealId)) throw new SaleConflict('invalid');
  const ref = db.doc('deals/' + dealId);
  const log = ref.collection('saleTransitions').doc('cancellation');
  const [doc, existing, fee] = await tx.getAll(
    ref,
    log,
    db.doc('saleCommissions/' + dealId),
  );
  const d = doc.data();
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  const reference = paymentReference(input.reference);
  const requestHash = createHash('sha256')
    .update(
      JSON.stringify([
        uid,
        dealId,
        input.digest,
        input.amountCents,
        reference,
        reason,
        input.confirmed,
      ]),
    )
    .digest('hex');
  if (existing.exists) {
    if (
      action === 'cancelSale' &&
      existing.get('requestHash') === requestHash &&
      d?.stage === 'lost' &&
      d.saleCancelled
    )
      return { ok: true };
    throw new SaleConflict('stale');
  }
  if (
    !d ||
    d.id !== dealId ||
    !Array.isArray(d.stageHistory) ||
    !['reserved', 'contract', 'paying', 'handover', 'closed'].includes(
      d.stage,
    ) ||
    ![d.userId, d.projectId, d.ownerId, d.destinationId, d.saleUnitId].every(
      validId,
    ) ||
    isDemoDocument('properties', d.projectId)
  )
    throw new SaleConflict('review');
  const project = db.doc('properties/' + d.projectId);
  const [p, unit, owner, transition] = await tx.getAll(
    project,
    project.collection('units').doc(d.saleUnitId),
    project.collection('owners').doc(d.userId),
    ref.collection('saleTransitions').doc(String(d.stageHistory.length - 1)),
  );
  if (
    !p.exists ||
    p.get('ownerId') !== d.ownerId ||
    p.get('destinationId') !== d.destinationId ||
    !transition.exists ||
    transition.get('unitId') !== d.saleUnitId ||
    transition.get('to') !== d.stage ||
    !unit.exists ||
    unit.get('propertyId') !== d.projectId ||
    unit.get('ownerId') !== d.ownerId ||
    unit.get('saleHeld') !== true ||
    unit.get('status') !== (d.stage === 'closed' ? 'sold' : 'reserved')
  )
    throw new SaleConflict('unavailable');
  const commission = fee.data();
  if (commission) {
    if (
      commission.dealId !== dealId ||
      commission.status !== 'reversed' ||
      !matchesDeal(commission, d) ||
      commission.currency !== 'USD' ||
      saleCommissionUsd(d.agreedPriceUsd, commission.rateBps) !==
        commission.commissionUsd ||
      !paymentReference(commission.reference) ||
      !paymentReference(commission.reversalReference)
    )
      throw new SaleConflict('commission');
    const [receipt, reversal] = await tx.getAll(
      db.doc(proofPath(commission.reference)),
      db.doc(proofPath(commission.reversalReference)),
    );
    if (
      !verified(commission, receipt.data()) ||
      !verified(commission, reversal.data(), true)
    )
      throw new SaleConflict('commission');
  }
  const entries = await checkSaleEntries(
    tx,
    ref,
    'settle',
    d.agreedPriceUsd,
    destinationDay(d.destinationId),
  );
  if (
    d.stage === 'closed' &&
    (!entries.paid ||
      entries.paid !== Math.round(d.agreedPriceUsd * 100) ||
      entries.scheduled !== entries.paid)
  )
    throw new SaleConflict('balance');
  // Access is project-wide. Preserve a separate right obtained from another purchase.
  const revoke = owner.exists && owner.get('dealId') === dealId;
  let replacement: DocumentData | undefined;
  if (revoke) {
    if (
      owner.get('uid') !== d.userId ||
      owner.get('propertyId') !== d.projectId ||
      owner.get('unitId') !== d.saleUnitId
    )
      throw new SaleConflict('ownership');
    const other = await tx.get(
      db.collection('deals').where('userId', '==', d.userId).limit(501),
    );
    if (other.size > 500) throw new SaleConflict('review');
    const alternate = other.docs.find(
      (r) =>
        r.id !== dealId &&
        r.get('projectId') === d.projectId &&
        ['contract', 'paying', 'handover', 'closed'].includes(r.get('stage')),
    );
    if (alternate) {
      if (
        !validId(alternate.get('saleUnitId')) ||
        alternate.get('saleUnitId') === d.saleUnitId ||
        alternate.get('ownerId') !== d.ownerId
      )
        throw new SaleConflict('ownership');
      const alternativeUnit = await tx.get(
        project.collection('units').doc(alternate.get('saleUnitId')),
      );
      if (
        !alternativeUnit.exists ||
        alternativeUnit.get('saleHeld') !== true ||
        alternativeUnit.get('status') !==
          (alternate.get('stage') === 'closed' ? 'sold' : 'reserved')
      )
        throw new SaleConflict('ownership');
      replacement = {
        dealId: alternate.id,
        unitId: alternate.get('saleUnitId'),
      };
    }
  }
  const summary = {
    dealId,
    physicalId: d.saleUnitId,
    paid: entries.paid,
    remaining: entries.scheduled - entries.paid,
    access: replacement ? 'transfer' : revoke ? 'revoke' : 'keep',
  };
  const digest = createHash('sha256')
    .update(
      JSON.stringify([
        summary,
        entries,
        replacement || null,
        ...[doc, unit, owner, fee].map((s) => s.updateTime || null),
      ]),
    )
    .digest('hex');
  if (action === 'cancelPreview') return { ...summary, digest };
  if (
    input.digest !== digest ||
    input.confirmed !== true ||
    input.amountCents !== entries.paid ||
    !reference ||
    reason.length < 5 ||
    reason.length > 240
  )
    throw new SaleConflict('stale');
  const proof = await tx.get(db.doc(proofPath(reference)));
  if (proof.exists) throw new SaleConflict('duplicate');
  const inquiry = validId(d.inquiryId) ? await tx.get(db.doc('investmentInquiries/' + d.inquiryId)) : undefined;
  const at = FieldValue.serverTimestamp();
  if (inquiry?.exists && inquiry.get('userId') === d.userId)
    tx.update(inquiry.ref, { status: inquiryStatus('lost'), updatedAt: at });
  tx.create(proof.ref, {
    action: 'sale_external_cancellation',
    dealId,
    by: uid,
    at,
    reference,
    currency: 'USD',
    amountCents: entries.paid,
  });
  tx.create(log, {
    ...summary,
    entries,
    previousStage: d.stage,
    previousAccess: revoke ? owner.data() : null,
    reference,
    reason,
    at,
    by: uid,
    requestHash,
  });
  if (revoke) {
    if (replacement) tx.update(owner.ref, { ...replacement, updatedAt: at });
    else tx.delete(owner.ref);
  }
  tx.update(unit.ref, {
    status: 'available',
    saleHeld: FieldValue.delete(),
    updatedAt: at,
  });
  tx.update(ref, {
    stage: 'lost',
    saleCancelled: true,
    saleRefundCents: entries.paid,
    updatedAt: at,
    stageHistory: [
      ...d.stageHistory,
      { stage: 'lost', at: new Date().toISOString(), by: uid },
    ],
  });
  return { ok: true };
}
