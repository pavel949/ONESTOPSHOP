import {
  FieldValue,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore';
import { canMoveDeal, DEAL_STAGES } from '../src/domain/deals';
import { destinationDay } from '../src/domain/destinationClock';
import { becomesOwnerAt, buildOwnerBody } from '../src/domain/projectContent';
import { isDemoDocument } from '../src/data/seedPaths';
export class SaleConflict extends Error {}
const validId = (id: unknown) =>
  typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
function cents(n: number) {
  const c = Math.round(n * 100);
  if (!Number.isSafeInteger(c) || c <= 0 || c / 100 !== n)
    throw new SaleConflict('amount');
  return c;
}
export async function checkSaleEntries(
  tx: Transaction,
  ref: DocumentReference,
  to: string,
  price: number,
  today: string,
) {
  const rows = await tx.get(
    ref
      .collection('entries')
      .where('kind', 'in', ['payment', 'handover'])
      .limit(501),
  );
  if (rows.size > 500) throw new SaleConflict('review');
  const settled: string[] = [];
  let paid = 0,
    scheduled = 0;
  for (const row of rows.docs) {
    const e = row.data();
    if (e.kind === 'handover') {
      if (to === 'closed' && e.status !== 'done')
        throw new SaleConflict('snags');
      continue;
    }
    if (
      !['due', 'paid'].includes(e.status) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(e.date) ||
      !Number.isFinite(Date.parse(e.date)) ||
      new Date(e.date).toISOString().slice(0, 10) !== e.date
    )
      throw new SaleConflict('review');
    scheduled += cents(e.amountUsd);
    if (e.status === 'paid') {
      paid += cents(e.amountUsd);
      settled.push(row.id);
    }
    if (!Number.isSafeInteger(scheduled)) throw new SaleConflict('balance');
    if (
      e.status !== 'paid' &&
      ['handover', 'closed'].includes(to) &&
      e.date < today
    )
      throw new SaleConflict('overdue');
  }
  if (to === 'lost' && paid) throw new SaleConflict('refund');
  if (
    scheduled &&
    to === 'closed' &&
    (scheduled !== paid || paid !== cents(price))
  )
    throw new SaleConflict('balance');
  if (price && scheduled > cents(price)) throw new SaleConflict('balance');
  return { paid, scheduled, settled };
}
/** The buyer's account shows the request, so its status follows the deal. */
export const inquiryStatus = (stage: string) =>
  stage === 'viewing' ? 'in_review' : ['closed', 'lost'].includes(stage) ? 'closed' : 'reserved';
export async function transitionSale(
  db: Firestore,
  tx: Transaction,
  uid: string,
  input: DocumentData,
) {
  const { dealId, from, to, version } = input;
  if (!validId(dealId)) throw new SaleConflict('invalid');
  const ref = db.collection('deals').doc(dealId);
  const d = (await tx.get(ref)).data();
  if (
    !d ||
    !DEAL_STAGES.includes(from) ||
    from !== d.stage ||
    !Array.isArray(d.stageHistory) ||
    d.stageHistory.length !== version ||
    !canMoveDeal(from, to) ||
    d.agreedPriceUsd !== input.previousPrice
  )
    throw new SaleConflict('stale');
  if (
    ![d.projectId, d.ownerId, d.userId, d.destinationId].every(validId) ||
    isDemoDocument('properties', d.projectId) ||
    !['buy_new', 'buy_resale', 'buy_assignment'].includes(d.dealMode)
  )
    throw new SaleConflict('invalid');
  const project = db.collection('properties').doc(d.projectId);
  const p = (await tx.get(project)).data();
  if (!p || p.ownerId !== d.ownerId || p.destinationId !== d.destinationId)
    throw new SaleConflict('invalid');
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (to === 'lost' && (!reason || reason.length > 500))
    throw new SaleConflict('reason');
  const price = input.price ?? d.agreedPriceUsd;
  if (price !== undefined || to === 'closed') cents(price);
  const day = destinationDay(d.destinationId);
  await checkSaleEntries(tx, ref, to, price, day);
  const unitId = d.saleUnitId || input.physicalId;
  const units = project.collection('units');
  const binding = to !== 'viewing' && to !== 'lost';
  if (binding && !unitId && !(await tx.get(units.limit(1))).empty)
    throw new SaleConflict('choose');
  const ownerRef = project.collection('owners').doc(d.userId);
  const owner = (await tx.get(ownerRef)).data();
  if (
    to === 'lost' &&
    (await tx.get(db.doc('saleCommissions/' + dealId))).exists
  )
    throw new SaleConflict('commission');
  if (to === 'lost' && owner?.dealId === dealId)
    throw new SaleConflict('ownership');
  const inquiry = validId(d.inquiryId) ? await tx.get(db.doc('investmentInquiries/' + d.inquiryId)) : undefined;
  const stamp = FieldValue.serverTimestamp();
  if (unitId) {
    if (!validId(unitId) || (!binding && !d.saleUnitId))
      throw new SaleConflict('invalid');
    const unit = units.doc(unitId);
    const u = (await tx.get(unit)).data();
    if (
      !u ||
      u.propertyId !== d.projectId ||
      u.ownerId !== d.ownerId ||
      (d.phaseId && d.phaseId !== u.phaseId) ||
      (d.buildingId && d.buildingId !== u.buildingId) ||
      (d.unitId && d.unitId !== unitId && d.unitId !== u.typeId) ||
      (d.saleUnitId
        ? u.status !== 'reserved' || !u.saleHeld
        : u.status !== 'available' ||
          u.saleHeld ||
          !u.offers?.some((o: DocumentData) => o.mode === 'sale'))
    )
      throw new SaleConflict('unavailable');
    tx.update(unit, {
      status:
        to === 'lost' ? 'available' : to === 'closed' ? 'sold' : 'reserved',
      saleHeld: to === 'lost' ? FieldValue.delete() : true,
      updatedAt: stamp,
    });
  }
  if (becomesOwnerAt(to) && !owner)
    tx.create(ownerRef, {
      ...buildOwnerBody(d.userId, d.projectId, dealId, unitId || d.unitId, day),
      createdAt: stamp,
      updatedAt: stamp,
    });
  tx.update(ref, {
    stage: to,
    stageHistory: [
      ...d.stageHistory,
      { stage: to, at: new Date().toISOString(), by: uid },
    ],
    saleUnitId: unitId || null,
    ...(price ? { agreedPriceUsd: price } : {}),
    updatedAt: stamp,
  });
  if (inquiry?.exists && inquiry.get('userId') === d.userId)
    tx.update(inquiry.ref, { status: inquiryStatus(to), updatedAt: stamp });
  tx.create(ref.collection('saleTransitions').doc(String(version)), {
    from,
    to,
    reason,
    by: uid,
    at: stamp,
    unitId: unitId || null,
    price: price ?? null,
  });
  return { ok: true };
}
