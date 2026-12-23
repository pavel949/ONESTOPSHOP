import {commissionUsd} from '../src/domain/commissionMoney';
import {agentBooks,type Share87} from './agentBooks';
import { createHash } from 'node:crypto';
import type { Firestore, Transaction, DocumentData } from 'firebase-admin/firestore';
import { paymentReference } from '../src/domain/paymentReference';
import { readOfflineRows } from './offline';
import { readSaleRows } from './saleFinance';

export type CashEvent = {
  day:string;
  amount:number; // signed USD cents
  category:'receipt'|'refund'|'payout'|'recovery'|'collection'|'sale'|'reversal';
}
export type BusinessRow = {
  movements?:CashEvent[];
  source: 'offline' | 'direct' | 'sale';
  id: string;
  orderId: string;
  orderSource: 'serviceTickets' | 'bookings' | 'directOrders' | 'deals';
  state: string;
  review: boolean;
  assetSource?: string;
  assetId?: string;
  partnerId?: string;
  date?: string;
  firstReceiptAt?: string;
  originalFeeCents?: number;
  payoutBlocked?: boolean;
  /** Supplier share kept by the company because the listing is its own. */
  retainedCents?: number;
  dueAt?: string;
  disputed?: boolean;
  feeUsd: number;
  receivedUsd: number;
  dueUsd: number;
  paidOutUsd: number;
  payableUsd: number;
  grossUsd: number;
  refundedUsd: number;
  heldUsd: number;
};
export type BusinessReport = {
  destination: string;
  asOf: string;
  currency: 'USD';
  reviewCount: number;
  unassignedCount: number;
  offline: {
    receivedUsd: number;
    refundedUsd: number;
    heldUsd: number;
    feeUsd: number;
    payableUsd: number;
    paidOutUsd: number;
  };
  direct: { collectedUsd: number; dueUsd: number; overdueUsd: number };
  sales: { receivedUsd: number; reversedUsd: number; netUsd: number };
  rows: BusinessRow[];
  agents?: {shares:Share87[];errors:string[]};
};
const valid = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(v);
const money = (n: number) =>
  Number.isFinite(n) &&
  n >= 0 &&
  Number.isSafeInteger(Math.round(n * 100)) &&
  Math.round(n * 100) / 100 === n;
const day = (v: unknown) =>
  typeof v === 'string' && Number.isFinite(Date.parse(v))
    ? new Date(v).toISOString().slice(0, 10)
    : undefined;
const plus = (a: number, b: number) => {
  const c = Math.round(a * 100) + Math.round(b * 100);
  if (!Number.isSafeInteger(c)) throw Error('Report exceeds numeric precision');
  return c / 100;
};
const cold = {
  feeUsd: 0,
  receivedUsd: 0,
  dueUsd: 0,
  paidOutUsd: 0,
  payableUsd: 0,
  grossUsd: 0,
  refundedUsd: 0,
  heldUsd: 0,
};
const orderPath = (i: DocumentData) =>
  valid(i.referenceId) ? (i.billingType === 'service' ? 'serviceTickets/' : 'bookings/') + i.referenceId : '';
const sources = (i: DocumentData) =>
  i.billingType === 'service'
    ? ['serviceProviders', 'catalogOfferings']
    : ['properties', 'stays', 'charters', 'catalogOfferings'];
const asset = (i: DocumentData, b?: DocumentData) =>
  i.billingType === 'service' ? b?.providerId : b?.stayId;
const canonical = (s: string) => (s === 'mobility' ? 'catalogOfferings' : s);
const directAsset = (d: DocumentData) =>
  ['serviceProviders', 'catalogOfferings', 'charters', 'stays', 'properties'].includes(canonical(d.source)) &&
  valid(d.listingId)
    ? canonical(d.source) + '/' + d.listingId
    : '';
const proofPath = (r: unknown) => {
  const normalized = paymentReference(r);
  return normalized
    ? 'auditLog/offline_' + createHash('sha256').update(normalized.replace(/ /g, '')).digest('hex')
    : '';
};

// Only expose dispute presence, never free text or customer details.
export function directReportFlags(r:DocumentData):Pick<BusinessRow,'disputed'|'dueAt'> {
  return {
    ...(r.dispute ? {disputed:true} : {}),
    ...(r.status==='approved' ? {dueAt:new Date(r.dueAt).toISOString()} : {}),
  };
}

function directValid(id: string, r: DocumentData, refs: Map<string, DocumentData>) {
  const created = refs.get('auditLog/create_' + id);
  const amended = r.priceAmendment !== undefined || r.originalAmountUsd !== undefined;
  if (amended) {
    const proof = refs.get('auditLog/amend_'+id+'_'+r.priceAmendment);
    if (r.source !== 'charters' || r.rentalKind !== 'yacht' || proof?.action !== 'direct_reschedule' ||
        proof.orderId !== id || proof.by !== r.buyerId || proof.supplierId !== r.supplierId ||
        proof.incident?.id !== r.priceAmendment || proof.incident?.kind !== 'weather' ||
        proof.incident?.reporter !== 'supplier' || proof.incident?.proposedUsd !== r.amountUsd ||
        proof.amountUsd !== r.amountUsd || proof.commissionUsd !== r.commissionUsd ||
        proof.originalAmountUsd !== r.originalAmountUsd || created?.amountUsd !== r.originalAmountUsd ||
        r.commissionRatePct !== created?.commissionRatePct ||
        commissionUsd(r.amountUsd,r.commissionRatePct,r.commissionPrecision) !== r.commissionUsd) return false;
  }
  if (
    !directAsset(r) ||
    r.id !== id ||
    !valid(r.supplierId) ||
    !valid(r.buyerId) ||
    !money(r.amountUsd) ||
    !r.amountUsd ||
    !money(r.commissionUsd) ||
    r.commissionUsd > r.amountUsd ||
    !money(r.collectedUsd) ||
    r.collectedUsd > r.commissionUsd ||
    !Array.isArray(r.payments) ||
    created?.action !== 'direct_order_created' ||
    created.by !== r.buyerId ||
    r.commissionPrecision !== created.commissionPrecision ||
    ['supplierId', ...(amended ? [] : ['amountUsd','commissionUsd']), 'listingId', 'source', 'destinationId'].some(
      (k) => created[k] !== r[k],
    ) ||
    created.orderId !== id
  )
    return false;
  if (r.status !== 'approved')
    return (
      ['requested', 'accepted', 'received', 'completed', 'cancelled', 'refunded'].includes(r.status) &&
      !r.collectedUsd &&
      !r.payments.length
    );
  if (
    !day(r.approvedAt) ||
    !Number.isFinite(Date.parse(r.dueAt)) ||
    !r.completedAt ||
    !r.receivedAt ||
    r.dispute ||
    (r.depositUsd && !r.depositReturnedAt)
  )
    return false;
  const seen = new Set<string>();
  let total = 0;
  for (const p of r.payments) {
    const path = proofPath(p?.reference);
    const proof = refs.get(path);
    if (
      !proof ||
      seen.has(path) ||
      !money(p.amountUsd) ||
      !p.amountUsd ||
      !valid(proof.by) ||
      proof.by === r.buyerId ||
      proof.by === r.supplierId ||
      proof.action !== 'collect' ||
      proof.currency !== 'USD' ||
      proof.orderId !== id ||
      proof.amountUsd !== p.amountUsd ||
      proof.reference !== p.reference ||
      proof.at !== p.at ||
      !Number.isFinite(Date.parse(p.at))
    )
      return false;
    seen.add(path);
    total = plus(total, p.amountUsd);
  }
  return total === r.collectedUsd;
}

// One snapshot across the three ledgers. All-time USD, not a bank balance or period P&L.
// Never report the supplier's own payment volume or a property price as platform receipts.
export async function businessReport(db: Firestore, destination: string): Promise<BusinessReport> {
  if (!valid(destination)) throw Error('Invalid destination');
  return db.runTransaction(tx=>readBooks(db,destination,tx),{readOnly:true});
}
export type Movement={hash:string;day:string;amount:number;category:string;document:string;session?:string};
export async function readBooks(db:Firestore,destination:string,tx:Transaction,movements?:Movement[]):Promise<BusinessReport>{
      if(!valid(destination))throw Error('destination');
      function add(row:BusinessRow,reference:unknown,date:unknown,amount:number,category:CashEvent['category'],document:string,session?:string){
        // Return only day and signed cents to the owner UI. Proof identifiers stay server-side.
        const at=day(date);
        if(!at||!Number.isSafeInteger(amount)||!amount)throw Error('Invalid movement');
        (row.movements??=[]).push({day:at,amount,category});
        if(!movements)return;
        const hash=category==='payout'?String(reference):proofPath(reference).split('offline_')[1];
        if(!hash||!/^[a-f0-9]{64}$/.test(hash)||!Number.isSafeInteger(amount)||!amount)throw Error('Invalid movement');
        movements.push({hash,day:at,amount,category,document,...(session?{session}:{})})
      }

      const direct = await tx.get(db.collection('directOrders'));
      const now = direct.readTime.toDate().toISOString();
      const out: BusinessReport = {
        destination,
        asOf: now,
        currency: 'USD',
        reviewCount: 0,
        unassignedCount: 0,
        rows: [],
        offline: { receivedUsd: 0, refundedUsd: 0, heldUsd: 0, feeUsd: 0, payableUsd: 0, paidOutUsd: 0 },
        direct: { collectedUsd: 0, dueUsd: 0, overdueUsd: 0 },
        sales: { receivedUsd: 0, reversedUsd: 0, netUsd: 0 },
      };
      const invoices = new Map<string, DocumentData>(),
        deals = new Map<string, DocumentData>();
      const offline = await readOfflineRows(db, tx, invoices);
      const sales = await readSaleRows(db, tx, deals);
      const refs = new Map<string, DocumentData>();
      const read = async (paths: Set<string>) => {
        const keys = [...paths].filter(Boolean);
        for (let n = 0; n < keys.length; n += 150) {
          const batch = await tx.getAll(...keys.slice(n, n + 150).map((k) => db.doc(k)));
          for (const d of batch) if (d.exists) refs.set(d.ref.path, d.data()!);
        }
      };
      const paths = new Set([...invoices.values()].map(orderPath));
      for (const d of direct.docs) {
        const r = d.data();
        paths.add('auditLog/create_' + d.id);
        if(typeof r.priceAmendment==='string' && /^[a-f0-9-]{36}$/.test(r.priceAmendment))
          paths.add('auditLog/amend_'+d.id+'_'+r.priceAmendment);
        if (!r.destinationId) paths.add(directAsset(r));
        if (Array.isArray(r.payments)) for (const p of r.payments) paths.add(proofPath(p?.reference));
      }
      await read(paths);
      const listings = new Set<string>();
      for (const i of invoices.values()) {
        const id = asset(i, refs.get(orderPath(i)));
        if (valid(id)) for (const s of sources(i)) listings.add(s + '/' + id);
      }
      await read(listings);
      function here(region: unknown) {
        if (!valid(region)) out.unassignedCount++;
        return region === destination;
      }
      function record(row: BusinessRow) {
        if (row.review) out.reviewCount++;
        out.rows.push(row);
      }
      // One statement line must never clear only a regional fragment of a payment.
      const externalSessions = new Set(offline.filter(line => {
        const invoice = invoices.get(line.id)!;
        return line.received && line.session &&
          (invoice.destinationId ?? refs.get(orderPath(invoice))?.destinationId) !== destination;
      }).map(line => line.session));
      for (const line of offline) {
        const i = invoices.get(line.id)!;
        const b = refs.get(orderPath(i));
        if (!here(i.destinationId ?? b?.destinationId)) continue;
        const key = asset(i, b);
        const matches = sources(i).filter((s) => valid(key) && refs.has(s + '/' + key));
        const state = line.state;
        const invalid =
          (line.received && externalSessions.has(line.session)) ||
          state === 'review' ||
          !b ||
          !valid(i.userId) ||
          !valid(i.payeeId) ||
          b.paymentReference !== i.paymentReference ||
          b.paymentMethod !== i.paymentMethod ||
          (i.billingType === 'service' ? b.price : b.totalAmount) !== i.amount ||
          !!b.directOrderId ||
          b.userId !== i.userId ||
          (b.destinationId && b.destinationId !== destination) ||
          (i.billingType === 'service' ? b.providerOwnerId : b.stayOwnerId) !== i.payeeId ||
          !['service', 'rental'].includes(i.billingType);
        const row: BusinessRow = {
          ...cold,
          source: 'offline',
          orderSource: i.billingType === 'service' ? 'serviceTickets' : 'bookings',
          id: line.id,
          orderId: valid(i.referenceId) ? i.referenceId : '',
          state: invalid ? 'review' : state,
          review: !!invalid,
          partnerId: i.payeeId,
          ...(matches.length === 1 ? { assetSource: matches[0], assetId: key } : {}),
        };
        if (!invalid) {
          row.grossUsd = line.amount / 100;
          if(line.received)add(row,line.receiptRef,line.received,line.amount,'receipt',line.id,line.session);
          if(line.returned)add(row,line.refundRef,line.returned,-(line.refundAmount ?? line.amount),'refund',line.id);
          if(line.sent)add(row,line.disbursementId,line.sent,-(line.net+line.recoveryAmount),'payout',line.id);
          if(line.recoveryAmount)add(row,line.recoveryRef,line.returned,line.recoveryAmount,'recovery',line.id);
          if (line.received) { row.receivedUsd = row.grossUsd; row.firstReceiptAt = line.received; }
          if (line.returned) row.refundedUsd = (line.refundAmount ?? line.amount) / 100;
          if (line.originalFee !== undefined) row.originalFeeCents = line.originalFee;
          if (line.payoutBlocked) row.payoutBlocked = true;
          if (line.retained) row.retainedCents = line.retained;
          if (line.released) {
            row.feeUsd = line.fee / 100;
            row.date = day(line.released);
          }
          if (state === 'held' || state === 'disputed') row.heldUsd = row.grossUsd;
          if (state === 'queued') row.payableUsd = line.net / 100;
          if (state === 'sent') row.paidOutUsd = line.net / 100;
          for (const k of Object.keys(out.offline) as (keyof BusinessReport['offline'])[])
            out.offline[k] = plus(out.offline[k], row[k]);
        }
        record(row);
      }
      for (const d of direct.docs) {
        const r = d.data();
        const legacy = refs.get(directAsset(r));
        if (!here(r.destinationId ?? (legacy?.ownerId === r.supplierId ? legacy?.destinationId : undefined)))
          continue;
        const review = !directValid(d.id, r, refs);
        const row: BusinessRow = {
          ...cold,
          source: 'direct',
          orderSource: 'directOrders',
          id: d.id,
          orderId: d.id,
          state: review ? 'review' : r.status,
          review,
          assetSource: canonical(r.source),
          assetId: r.listingId,
          partnerId: r.supplierId,
        };
        if (!review) {
          row.grossUsd = r.amountUsd;
          Object.assign(row, directReportFlags(r));
          if (r.status === 'approved') {
            for(const p of r.payments)add(row,p.reference,p.at,Math.round(p.amountUsd*100),'collection',d.id);
            if (r.payments.length) row.firstReceiptAt = r.payments.map((p:{at:string})=>new Date(p.at).toISOString()).sort()[0];
            row.date = day(r.approvedAt);
            row.feeUsd = r.commissionUsd;
            row.receivedUsd = r.collectedUsd;
            row.dueUsd = plus(r.commissionUsd, -r.collectedUsd);
            out.direct.collectedUsd = plus(out.direct.collectedUsd, row.receivedUsd);
            out.direct.dueUsd = plus(out.direct.dueUsd, row.dueUsd);
            if (Date.parse(r.dueAt) < Date.parse(now))
              out.direct.overdueUsd = plus(out.direct.overdueUsd, row.dueUsd);
          }
        }
        record(row);
      }
      for (const line of sales.rows) {
        const deal = deals.get(line.dealId)!;
        if (!here(deal.destinationId)) continue;
        const row: BusinessRow = {
          ...cold,
          source: 'sale',
          orderSource: 'deals',
          id: line.dealId,
          orderId: line.dealId,
          assetSource: 'properties',
          assetId: line.projectId,
          partnerId: deal.ownerId,
          review: line.needsReview,
          state: line.needsReview ? 'review' : line.status,
        };
        if (!line.needsReview) {
          add(row,line.reference,line.receivedAt,Math.round(line.commissionUsd*100),'sale',line.dealId);
          if(line.status==='reversed')add(row,line.reversalReference,line.reversedAt,-Math.round(line.commissionUsd*100),'reversal',line.dealId);
          row.firstReceiptAt = line.receivedAt;
          row.date = day(line.receivedAt);
          row.grossUsd = line.agreedPriceUsd;
          row.receivedUsd = line.commissionUsd;
          if (line.status === 'reversed') row.refundedUsd = line.commissionUsd;
          else row.feeUsd = line.commissionUsd;
          out.sales.receivedUsd = plus(out.sales.receivedUsd, row.receivedUsd);
          out.sales.reversedUsd = plus(out.sales.reversedUsd, row.refundedUsd);
          out.sales.netUsd = plus(out.sales.netUsd, row.feeUsd);
        }
        record(row);
      }
      out.agents=await agentBooks(db,tx,out,movements);
      return out;
}
