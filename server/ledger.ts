import {commissionUsd,CENT_PRECISION} from '../src/domain/commissionMoney';
import {poolUsage} from './marketPool'
import {exactRouteUsd} from '../src/domain/yachtOptions'
import {childTotal} from '../src/domain/tourPrograms'
import {marketAvailability} from './marketAvailability';
import {propertyConversation} from '../src/domain/guestThread';
import {markAnswered} from './leadDesk';
import {companyListing, retainPayout} from "./ownSettlement";
import {queueAlert, startOwnerAlerts} from "./ownerAlerts";
import {propertyOperator,needsTeam,recoverIncoming,registerIncoming,ownerUid,drainInbox} from "./resortInbox";
import {basketInWindow} from './basketQuote';
import { isDemoDocument } from '../src/data/seedPaths';
import { paymentReference as normalizeReceipt } from '../src/domain/paymentReference';
/**
 * Server-side settlement ledger.
 *
 * The browser may reserve (booking `pending`, invoice `unpaid`, inventory locks), but only this
 * module moves money states (`unpaid` -> `escrow`). It is activated by giving the server a
 * Firebase service account (FIREBASE_SERVICE_ACCOUNT_JSON) or Application Default Credentials.
 * Once active it writes `appMeta/ledger { serverEnforced: true }`, and firestore.rules then refuse
 * client-written escrow states. Without credentials the app keeps working in "client mode".
 */
import crypto from 'crypto';
import { reconcileStripeReview } from './stripeReview';
import { reconcileStripe, stripeAmountCents, type StripeEvent } from './stripe';
import { refundProof } from './refundProof';
import { stripeConfig } from './cardConfig';
import type { Express, Request, Response } from 'express';
import express from 'express';
import { cert, getApps, initializeApp, applicationDefault, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldPath, FieldValue, type Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { fetchImportSource, ImportFetchError } from './importFetch';
import { stayRange } from '../src/domain/realEstate';
import { DEFAULT_COMMISSIONS_REGISTRY } from '../src/utils/platformRegistries';
import { acceptedCommissionPcts, categoryCommissionPct, commissionIsSufficient, discountWithinSession, issuedAt, minimumLongStayTotal, minimumShortStayTotal, rentalVertical, splitIsConsistent } from '../src/domain/pricing';
import { verifyOrderBinding, dbReader } from './orderBindings';

type PaymentMethod = 'card' | 'promptpay_qr' | 'apple_pay' | 'bank_wire' | 'manager_invoice';
const ONLINE_METHODS: PaymentMethod[] = ['card', 'apple_pay'];
const HOLD_MINUTES = 30;
const MAX_DISCOUNT_RATIO = 0.4;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'pavel@ignatevestate.com';

let adminApp: App | null = null;
let adminDb: Firestore | null = null;
let initError: string | null = null;

export function initLedger(): boolean {
  if (adminDb) return true;
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    const projectId = process.env.LEDGER_PROJECT_ID || firebaseConfig.projectId;
    const options = process.env.FIRESTORE_EMULATOR_HOST
      ? { projectId } // local emulator suite (tests)
      : raw
        ? { credential: cert(JSON.parse(raw)), projectId }
        : process.env.GOOGLE_APPLICATION_CREDENTIALS || (process.env.K_SERVICE && process.env.K_REVISION) || process.env.CLOUD_RUN_JOB
          ? { credential: applicationDefault(), projectId }
          : null;
    if (!options) {
      initError = 'No FIREBASE_SERVICE_ACCOUNT_JSON configured';
      return false;
    }
    adminApp = getApps().find((a) => a.name === 'ledger') || initializeApp(options, 'ledger');
    const databaseId = process.env.FIRESTORE_EMULATOR_HOST
      ? '(default)'
      : (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)';
    adminDb = getFirestore(adminApp, databaseId);
    return true;
  } catch (err) {
    initError = 'Ledger initialization failed';
    adminDb = null;
    return false;
  }
}

/** Ids of approved projects, for the sitemap. Empty when the server has no database access. */
export async function listApprovedProjectIds(): Promise<string[]> {
  if (!adminDb) return [];
  const pageSize = 500;
  const base = adminDb.collection('properties').where('approvalStatus', '==', 'approved')
    .orderBy(FieldPath.documentId()).select().limit(pageSize);
  const ids: string[] = [];
  for (;;) {
    const page = await (ids.length ? base.startAfter(ids[ids.length - 1]) : base).get();
    ids.push(...page.docs.map(project => project.id));
    if (page.size < pageSize) return ids.filter(id => !isDemoDocument('properties', id));
  }
}

/** Public fields of one approved project, for the prerendered page. Returns null for anything not approved. */
export async function getApprovedProjectSummary(id: string): Promise<{
  id: string; title: string; destinationId?: string; description?: string; area?: string; developer?: string; completionQuarter?: string; minSalePriceUsd?: number; image?: string;
} | null> {
  if (!adminDb || isDemoDocument('properties', id)) return null;
  const snap = await adminDb.collection('properties').doc(id).get();
  const d = snap.data();
  if (!d || d.approvalStatus !== 'approved' || typeof d.title !== 'string') return null;
  return {
    id,
    title: d.title,
    destinationId: typeof d.destinationId === "string" ? d.destinationId : undefined,
    description: typeof d.description === 'string' ? d.description : undefined,
    area: typeof d.area === 'string' ? d.area : undefined,
    developer: typeof d.developerOrBrand === 'string' ? d.developerOrBrand : undefined,
    completionQuarter: typeof d.completionQuarter === 'string' ? d.completionQuarter : undefined,
    minSalePriceUsd: typeof d.minSalePrice === 'number' ? d.minSalePrice : undefined,
    image: typeof d.image === 'string' ? d.image : undefined,
  };
}

/** Appends one funnel event. Written by the server only; the rules deny every client read and write. */
export async function recordAnalyticsEvent(event: { name: string; sessionId?: string; lang?: string; props: Record<string, unknown> }): Promise<boolean> {
  if (!adminDb) return false;
  await adminDb.collection('analyticsEvents').add({ ...event, at: FieldValue.serverTimestamp() });
  return true;
}

let enforcementConfirmed = false;
export function settlementReady(): boolean {
  return enforcementConfirmed && Boolean(adminDb);
}

export function ledgerActive(): boolean {
  return Boolean(adminDb);
}

export function ledgerDb(): Firestore | null { return adminDb; }

export async function requireUser(req: Request): Promise<{ uid: string; email?: string } | null> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || !adminApp) return null;
  try {
    // Check revocation and disabled accounts even when the signed token has not expired.
    const decoded = await getAuth(adminApp).verifyIdToken(token, true);
    if (decoded.email_verified !== true) return null;
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    return null;
  }
}

function stripeKey(): string | null {
  return stripeConfig()?.key ?? null;
}

function simulatedPaymentsAllowed(): boolean {
  if (process.env.NODE_ENV === 'production' && !process.env.FIRESTORE_EMULATOR_HOST) return false;
  if (process.env.ALLOW_SIMULATED_PAYMENTS === 'true') return true;
  if (process.env.ALLOW_SIMULATED_PAYMENTS === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

/** Called by /api/payments/session when the ledger is active: the server keeps the quote. */
export async function recordPaymentSession(session: {
  expiresAt: Date;
  settlementCurrency: 'USD';
  thbPerUsd: number;
  thbAmount: number;
  sessionId: string;
  uid: string | null;
  grossAmountUsd: number;
  netAmountUsd: number;
  discountPct: number;
  promoCode?: string;
  paymentMethod: string;
  itemTitle: string;
}): Promise<void> {
  if (!adminDb) return;
  await adminDb.collection('paymentSessions').doc(session.sessionId).set({
    ...session,
    promoCode: session.promoCode || null,
    status: 'open',
    createdAt: FieldValue.serverTimestamp(),
  });
}

interface InvoiceDoc {
  confirmationId?: string;
  confirmedBy?: string;
  cancelledAt?: FirebaseFirestore.Timestamp;
  serviceReviewResolvedAt?: FirebaseFirestore.Timestamp;
  reviewRequired?: boolean;
  currencyCode?: string;
  settledVia?: string;
  id: string;
  userId: string;
  amount: number;
  status: string;
  referenceId: string;
  billingType: string;
  paymentMethod?: string;
  paymentReference?: string;
  discountAmount?: number;
  platformCommission?: number;
  providerPayout?: number;
}

/**
 * Floor for a booking in a unified project (`properties`): the unit type's own listed price
 * (or the project minimum when the booking names no unit), through the same rate-card rules the
 * storefront quotes with. Returns undefined when the booking is not for a project.
 */
async function projectPriceFloor(b: {
  stayId: string;
  unitId?: string;
  durationMonths: number;
  durationUnit?: string;
  checkInDate?: string;
}, thbPerUsd?: unknown): Promise<number | undefined> {
  const db = adminDb!;
  const projectSnap = await db.collection('properties').doc(b.stayId).get();
  if (!projectSnap.exists) return undefined;
  const project = projectSnap.data()!;
  const unit = b.unitId ? (await db.collection('properties').doc(b.stayId).collection('unitTypes').doc(b.unitId).get()).data() : undefined;
  const count = Math.max(1, Number(b.durationMonths) || 1);
  if (b.durationUnit === 'days') {
    return minimumShortStayTotal({
      checkInDate: b.checkInDate || new Date().toISOString().slice(0, 10),
      nights: count,
      baseNightlyRate: Number(unit?.pricePerNight) || Number(project.minPricePerNight) || 0,
      rateCard: project.rateCard,
      unitId: b.unitId,
      thbPerUsd: typeof thbPerUsd === 'number' ? thbPerUsd : undefined,
    });
  }
  return minimumLongStayTotal(Number(unit?.pricePerMonth) || Number(project.minPricePerMonth) || 0, count);
}

/**
 * Recomputes a price floor from the listing itself. A client can choose dates and quantities,
 * but cannot pay less than the listed rate minus the maximum promo allowance.
 */
async function priceFloorFor(inv: InvoiceDoc,rate:unknown): Promise<number | null | 'route-review'> {
  if (!adminDb) return null;
  const db = adminDb;
  const bookingSnap = await db.collection('bookings').doc(inv.referenceId).get();
  if (bookingSnap.exists) {
    const b = bookingSnap.data() as {
      stayId: string;
      unitId?: string;
      checkInDate?: string;
      durationMonths: number;
      durationUnit?: string;
      monthlyRate: number;
    };
    const route=bookingSnap.get('yachtRoute')
    if(route&&bookingSnap.id.startsWith('chbk_')&&(await db.collection('charters').doc(b.stayId).get()).exists){
      const exactRoute=exactRouteUsd(route,rate)
      return exactRoute && cents(inv.amount)+cents(inv.discountAmount??0)===cents(exactRoute)?exactRoute:'route-review'
    }
    const exact = await projectPriceFloor(b, rate);
    if (exact !== undefined) return exact > 0 ? exact : null;
    const units = Math.max(1, Number(b.durationMonths) || 1);
    const lookups: Array<[string, (d: FirebaseFirestore.DocumentData) => number | null]> = [
      ['stays', (d) => (b.durationUnit === 'days' ? d.pricePerNight : d.pricePerMonth) ?? null],
      ['charters', (d) => units >= 7 ? d.pricePerWeek / 7 : d.pricePerDay ?? null],
      ['catalogOfferings', (d) => d.priceAmount ?? null],
    ];
    for (const [col, rateOf] of lookups) {
      const snap = await db.collection(col).doc(b.stayId).get();
      if (snap.exists) {
        const kids=bookingSnap.get('childrenCount')
        if(kids!==undefined){
          const d=snap.data()!
          if(col!=='catalogOfferings'||!d.destinationId||bookingSnap.get('guestsCount')!==units)return Infinity
          const config=(await db.collection('platformRegistries').doc('tour_programs_'+d.destinationId).get()).data()?.payload?.programs?.[b.stayId]
          const total=childTotal(d,units,kids,config)
          if(!total||config?.childUsd!==bookingSnap.get('childUsd')||config?.maxAge!==bookingSnap.get('childMaxAge'))return Infinity
          return total
        }
        const rate = rateOf(snap.data()!);
        return rate ? Math.floor(rate * units * (1 - MAX_DISCOUNT_RATIO)) : null;
      }
    }
    return null;
  }
  const ticketSnap = await db.collection('serviceTickets').doc(inv.referenceId).get();
  if (ticketSnap.exists) {
    const t = ticketSnap.data() as { providerId: string; quantity?: number };
    for (const col of ['serviceProviders', 'catalogOfferings']) {
      const snap = await db.collection(col).doc(t.providerId).get();
      if (snap.exists) {
        const rate = Number(snap.data()!.priceAmount) || 0;
        return rate ? Math.floor(rate * Math.max(1, Number(t.quantity) || 1) * (1 - MAX_DISCOUNT_RATIO)) : null;
      }
    }
  }
  return null;
}

/**
 * Rental rules the browser cannot be trusted with: the Hotel Act minimum stay for the project's
 * verified licence, and unit capacity across overlapping bookings. Returns a reason or null.
 */
async function bookingRuleViolation(inv: InvoiceDoc, tx?: FirebaseFirestore.Transaction): Promise<string | null> {
  const db = adminDb!;
  const read = (ref: FirebaseFirestore.DocumentReference) => tx ? tx.get(ref) : ref.get();
  const service = inv.billingType === 'service';
  const snap = await read(db.collection(service?'serviceTickets':'bookings').doc(inv.referenceId));
  return marketAvailability(db,snap,tx);
}

type SettleState = 'escrow' | 'awaiting_payment' | 'awaiting_transfer' | 'incomplete' | 'review' | 'not_found';

async function invoiceRows(sessionId: string, uid: string) {
  const snap = await adminDb!
    .collection('invoices')
    .where('paymentReference', '==', sessionId)
    .where('userId', '==', uid)
    .get();
  return snap.docs;
}

async function loadSessionInvoices(sessionId: string, uid: string) {
  return (await invoiceRows(sessionId, uid)).map(d => d.data() as InvoiceDoc);
}

async function moveToEscrow(invoices: InvoiceDoc[], sessionId: string, via: string, sessionExtra: Record<string, unknown> = {}): Promise<boolean> {
  const db = adminDb!;
  return db.runTransaction(async batch=>{
  const pending=invoices.filter(i=>i.status==='unpaid')
  for(const inv of pending){
    const snapshot=await batch.get(db.collection('invoices').doc(inv.id))
    if(snapshot.get('status')!=='unpaid'||snapshot.get('cancelledAt')||await bookingRuleViolation(inv,batch))return false
  }
  const orders=await Promise.all(pending.map(i=>batch.get(db.collection(i.billingType==='service'?'serviceTickets':'bookings').doc(i.referenceId))))
  for (const inv of invoices) {
    if (inv.status !== 'unpaid') continue;
    batch.update(db.collection('invoices').doc(inv.id), {
      status: 'escrow',
      settledVia: via,
      updatedAt: FieldValue.serverTimestamp(),
    });
    const bookingRef = db.collection('bookings').doc(inv.referenceId);
    const bookingSnap = orders.find(o=>o.ref.path===bookingRef.path);
    if (bookingSnap?.exists && bookingSnap.data()!.status === 'pending') {
      batch.update(bookingRef, { status: 'escrow', updatedAt: FieldValue.serverTimestamp() });
    }
    batch.set(
      db.collection('users').doc(inv.userId).collection('notifications').doc(`pay_${inv.id}`),
      {
        id: `pay_${inv.id}`,
        kind: 'payment_escrow',
        titleRu: 'Оплата получена',
        titleEn: 'Payment received',
        referenceId: inv.referenceId,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      }
    );
  }
  batch.update(db.collection('paymentSessions').doc(sessionId), {
    status: 'paid',
    paidVia: via,
    paidAt: FieldValue.serverTimestamp(),
    ...sessionExtra,
  });
  return true;
  });
}

async function flagForReview(invoices: InvoiceDoc[]): Promise<void> {
  const db = adminDb!;
  const batch = db.batch();
  for (const inv of invoices) batch.update(db.collection('invoices').doc(inv.id), { reviewRequired: true, updatedAt: FieldValue.serverTimestamp() });
  await batch.commit();
}

/**
 * Commission authority. The browser states a commission on each invoice; the server recomputes
 * the rate owed from the commissions registry, the partner account and the listing, and refuses
 * to settle an invoice where the platform would receive less. Invoices without a claimed vertical
 * (legacy flows) are left to the other checks. Returns a reason string when the invoice fails.
 */
async function commissionViolation(inv: InvoiceDoc): Promise<string | null> {
  const db = adminDb!;
  const claimed = (inv as { verticalKey?: string }).verticalKey;
  if (!claimed || inv.platformCommission === undefined) return null;
  const registrySnap = await db.collection('platformRegistries').doc('commissions').get();
  const defaults: Record<string, number> = {
    ...DEFAULT_COMMISSIONS_REGISTRY.verticalDefaults,
    ...((registrySnap.exists ? registrySnap.data()!.verticalDefaults : {}) || {}),
  };

  let vertical = claimed;
  let listingId: string | undefined;
  const bookingSnap = await db.collection('bookings').doc(inv.referenceId).get();
  if (bookingSnap.exists) {
    const b = bookingSnap.data() as { stayId?: string; durationMonths?: number; durationUnit?: string };
    listingId = b.stayId;
    if (['short_term_rental', 'long_term_rental'].includes(claimed)) {
      vertical = rentalVertical(b.durationUnit, Number(b.durationMonths) || 1);
      if (vertical !== claimed) return 'Commission category does not match the booking';
    }
  } else {
    const t = (await db.collection('serviceTickets').doc(inv.referenceId).get()).data() as { providerId?: string } | undefined;
    listingId = t?.providerId;
  }
  // Experiences take their rate from a vertical registry the server does not hold: not verifiable here.
  if (vertical === 'experience_charter') return null;
  if (!(vertical in defaults)) return 'Unknown commission category';

  let listingOverride: unknown;
  let categoryPct: number | undefined;
  if (listingId) {
    for (const col of ['properties', 'stays', 'charters', 'catalogOfferings', 'serviceProviders']) {
      const snap = await db.collection(col).doc(listingId).get();
      if (snap.exists) {
        listingOverride = snap.data()!.commissionOverridePct;
        if (col === 'catalogOfferings' && snap.get('verticalId'))
          categoryPct = categoryCommissionPct((await db.collection('catalogVerticals').doc(snap.get('verticalId')).get()).get('commissionRate'));
        break;
      }
    }
  }
  let partnerOverride: unknown;
  const partnerId = (inv as { partnerId?: string }).partnerId;
  if (partnerId) {
    const partner = await db.collection('partnerAccounts').doc(partnerId).get();
    if (partner.exists && partner.data()!.status === 'approved') partnerOverride = partner.data()!.commissionOverridePct;
  }
  const ratePct = Math.min(...acceptedCommissionPcts({ registryDefaultPct: defaults[vertical], categoryPct, partnerOverridePct: partnerOverride, listingOverridePct: listingOverride }, issuedAt(inv)));
  return commissionIsSufficient({ amount: Number(inv.amount) || 0, platformCommission: inv.platformCommission, ratePct })
    ? null
    : `Platform commission is below the ${ratePct}% owed; sent to manual review`;
}

async function settle(sessionId: string, uid: string): Promise<{ state: SettleState; message?: string }> {
  const db = adminDb!;
  const sessionSnap = await db.collection('paymentSessions').doc(sessionId).get();
  if (!sessionSnap.exists) return { state: 'not_found' };
  const session = sessionSnap.data() as {
    thbPerUsd?: number;
    uid: string | null;
    grossAmountUsd?: number;
    promoCode?:string;
    netAmountUsd: number;
    paymentMethod: PaymentMethod;
    status: string;
  };
  if (session.uid && session.uid !== uid) return { state: 'not_found' };
  if (session.status === 'cancelled') return { state: 'review', message: 'Session cancelled' };
  const rows = await invoiceRows(sessionId, uid);
  const invoices = rows.map(row => row.data() as InvoiceDoc);
  if (invoices.some(i => i.cancelledAt || i.status === 'refunded')) {
    return { state: 'review', message: 'Order cancelled or refunded' };
  }
  if (session.status === 'paid') return { state: 'escrow' };
  if (!basketInWindow(sessionSnap, rows)) return { state: 'review', message: 'Basket outside quote window' };
  if (!invoices.length) return { state: 'incomplete', message: 'Waiting for invoices' };
  if (invoices.some(i => i.status !== 'unpaid' || !Number.isFinite(i.amount) || i.amount <= 0)) {
    return { state: 'review', message: 'Check invoice amounts and statuses before settlement' };
  }
  if (String(session.promoCode || '').split('+').includes('BUNDLE5')) {
    const groups = new Set<string>();
    for (const inv of invoices) {
      const service = inv.billingType === 'service';
      const order = (await db.collection(service ? 'serviceTickets' : 'bookings').doc(inv.referenceId).get()).data();
      const listing = service ? order?.providerId : order?.stayId;
      if (!listing || order?.userId !== uid || order.paymentReference !== sessionId)
        return { state: 'review', message: 'Bundle order missing' };
      const choices = service ? ['serviceProviders','catalogOfferings'] : ['properties','stays','charters','catalogOfferings'];
      const found = (await db.getAll(...choices.map(c=>db.collection(c).doc(listing)))).filter(x=>x.exists);
      if(found.length!==1) return {state:'review',message:'Bundle listing unresolved'};
      const source=found[0].ref.parent.id;
      if(source==='catalogOfferings'){
        const category=await db.collection('catalogVerticals').doc(found[0].get('verticalId')).get();
        if(!category.get('isActive')||(category.get('group')==='services')!==service)
          return {state:'review',message:'Bundle category mismatch'};
      }
      groups.add(service?'services':['properties','stays'].includes(source)?'stays':'experiences');
    }
    if(groups.size<2)return {state:'review',message:'Bundle requires two distinct categories'};
  }
  const totalCents = invoices.reduce((s, i) => s + cents(i.amount), 0);
  const quotedCents = cents(session.netAmountUsd);
  if (!Number.isSafeInteger(totalCents) || !Number.isSafeInteger(quotedCents))
    return { state: 'review', message: 'Invalid invoice or quote precision' };
  // Bundles write one invoice per item; settle only once the whole quote is present.
  if (totalCents !== quotedCents) {
    return { state: totalCents < quotedCents ? 'incomplete' : 'review', message: 'Invoice total does not match the payment quote' };
  }
  if (
    !discountWithinSession({
      sessionGrossUsd: Number(session.grossAmountUsd) || 0,
      sessionNetUsd: Number(session.netAmountUsd) || 0,
      invoiceDiscounts: invoices.map((i) => i.discountAmount ?? 0),
      invoiceCount: invoices.length,
    })
  ) {
    await flagForReview(invoices);
    return { state: 'review', message: 'Discounts do not match the payment session; sent to manual review' };
  }
  const badSplit = invoices.find((i) => !splitIsConsistent({ amount: Number(i.amount) || 0, platformCommission: i.platformCommission, providerPayout: i.providerPayout }));
  if (badSplit) {
    await flagForReview([badSplit]);
    return { state: 'review', message: 'Commission and payout do not add up; sent to manual review' };
  }
  for (const inv of invoices) {
    const reason = await commissionViolation(inv);
    if (reason) {
      await flagForReview([inv]);
      return { state: 'review', message: reason };
    }
  }
  for (const inv of invoices) {
    const floor = await priceFloorFor(inv,session.thbPerUsd);
    if(floor==='route-review'){
      await flagForReview([inv])
      return {state:'review',message:'Route requires THB price confirmation'}
    }
    const gross = (Number(inv.amount) || 0) + (Number(inv.discountAmount) || 0);
    if (floor !== null && gross < floor) {
      await db.collection('invoices').doc(inv.id).update({ reviewRequired: true, updatedAt: FieldValue.serverTimestamp() });
      return { state: 'review', message: 'Amount is below the listed price; sent to manual review' };
    }
  }
  for (const inv of invoices) {
    const violation = await bookingRuleViolation(inv);
    if (violation) {
      await db.collection('invoices').doc(inv.id).update({ reviewRequired: true, updatedAt: FieldValue.serverTimestamp() });
      return { state: 'review', message: violation };
    }
  }
  // Canonical binding: the invoice must point at this session's pending order and at the listing
  // that really owns the payee, destination, rate and commission. Anything else is held for review.
  try {
    for (const inv of invoices) await verifyOrderBinding(db, inv, { ...session, sessionId }, dbReader(db), { requirePending: false });
  } catch {
    await flagForReview(invoices);
    return { state: 'review', message: 'Order, counterparty or payment binding requires manual review' };
  }
  if (!ONLINE_METHODS.includes(session.paymentMethod)) return { state: 'awaiting_transfer' };
  if (stripeKey()) return { state: 'awaiting_payment' };
  if (simulatedPaymentsAllowed()) {
    if(!await moveToEscrow(invoices, sessionId, 'simulated_gateway'))return {state:'review',message:'Order or availability changed'};
    return { state: 'escrow' };
  }
  return { state: 'awaiting_payment', message: 'Online payments are not configured' };
}

function verifyStripeSignature(raw: Buffer, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  if (!Buffer.isBuffer(raw) || !/^\d+$/.test(parts.t || '') || !/^[a-f0-9]{64}$/.test(parts.v1 || '')) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${raw.toString('utf8')}`).digest('hex');
  return expected.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}

/** Cancels an unpaid booking, refunds its unpaid invoice record and frees its inventory locks. */
async function releaseBookingHold(db: Firestore, bookingId: string, reason: string): Promise<boolean> {
  const bookingRef = db.collection('bookings').doc(bookingId);
  const bookingSnap = await bookingRef.get();
  if (!bookingSnap.exists || bookingSnap.get('directOrderId') || bookingSnap.data()!.status !== 'pending') return false;
  const invSnap = await db.collection('invoices').where('referenceId', '==', bookingId).get();
  if (invSnap.docs.some((d) => d.data().status !== 'unpaid')) return false;
  const locks = await db.collection('inventoryLocks').where('bookingId', '==', bookingId).get();
  const batch = db.batch();
  batch.update(bookingRef, { status: 'cancelled', cancellationReason: reason, updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: bookingSnap.updateTime! });
  invSnap.docs.forEach((d) => batch.update(d.ref, { status: 'refunded', refundedAtText: new Date().toISOString().slice(0, 10), updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: d.updateTime }));
  locks.docs.forEach((l) => batch.delete(l.ref, { lastUpdateTime: l.updateTime }));
  await batch.commit();
  return true;
}

/** Releases unpaid online holds so abandoned checkouts don't block inventory. */
// Rotate through older pages too when the first 50 rows are all offline or open Stripe sessions.
let holdCursor: FirebaseFirestore.QueryDocumentSnapshot | undefined;
export async function sweepExpiredHolds(db: Firestore): Promise<void> {
  const cutoff = new Date(Date.now() - HOLD_MINUTES * 60_000);
  const page = db.collection('bookings').where('status', '==', 'pending').where('createdAt', '<', cutoff).limit(50);
  const stale = await (holdCursor ? page.startAfter(holdCursor) : page).get();
  holdCursor = stale.size === 50 ? stale.docs[49] : undefined;
  for (const doc of stale.docs) {
    const b = doc.data() as { paymentMethod?: string };
    if (!b.paymentMethod || !ONLINE_METHODS.includes(b.paymentMethod as PaymentMethod)) continue;
    // Stripe Checkout can remain open beyond the local hold. Only its verified expiry may release it.
    const paymentReference = doc.get('paymentReference');
    if (paymentReference && (await db.collection('paymentSessions').doc(paymentReference).get()).get('stripeSessionId')) continue;
    await releaseBookingHold(db, doc.id, 'Payment not completed in time');
  }
}

async function handleStripeEvent(event: StripeEvent): Promise<string> {
  if (event.type.startsWith('charge.dispute.') || event.type.startsWith('refund.') ||
      event.type === 'charge.refunded' || event.type === 'charge.refund.updated') {
    return reconcileStripeReview(adminDb!, event);
  }
  return reconcileStripe(adminDb!, event);
}

export function registerStripeWebhook(app: Express): void {
  // Must be registered before express.json(): Stripe signs the raw body.
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), async (req: Request, res: Response) => {
    const secret = process.env.FIRESTORE_EMULATOR_HOST ? process.env.STRIPE_WEBHOOK_SECRET : stripeConfig()?.webhook;
    if (!adminDb || !secret) return res.status(503).send('Webhook not configured');
    if (!verifyStripeSignature(req.body as Buffer, String(req.headers['stripe-signature'] || ''), secret)) {
      return res.status(400).send('Invalid signature');
    }
    let event: StripeEvent;
    try {
      event = JSON.parse((req.body as Buffer).toString('utf8')) as StripeEvent;
    } catch {
      return res.status(400).send('Invalid payload');
    }
    if (!/^evt_[a-zA-Z0-9_-]{1,200}$/.test(event?.id || '') || typeof event.type !== 'string' || !event.data?.object) return res.status(400).send('Invalid event');
    try {
      const outcome = await handleStripeEvent(event);
      return res.json({ received: true, outcome });
    } catch (err) {
      console.error('[ledger] stripe event failed');
      return res.status(500).send('Event handling failed'); // Stripe retries
    }
  });
}

const offlineMethod = (method: unknown) => method === 'bank_wire' || method === 'manager_invoice';

function receipt(value: unknown): string | null {
  return normalizeReceipt(value) || null;
}

function receiptId(value: string) {
  return 'offline_' + crypto.createHash('sha256').update(value.replace(/ /g, '')).digest('hex');
}

function cents(amount: unknown): number {
  if (typeof amount !== 'number' || amount < 0) return NaN;
  const value = Math.round(amount * 100);
  return Number.isSafeInteger(value) && value / 100 === amount ? value : NaN;
}

class TransferConflict extends Error {}

function checkTransfer(condition: unknown, message: string): asserts condition {
  if (!condition) throw new TransferConflict(message);
}

// Avoid same-instance transaction contention on either side of a receipt.
// Queue work, never results: each request must validate its own actor and
// amounts. Across instances the transaction and audit document remain decisive.
const pendingTransfers = new Map<string, Promise<void>>();
async function serializeTransfer<T>(sessionId: string, confirmationId: string, work: () => Promise<T>): Promise<T> {
  const keys = [sessionId, confirmationId]; // disjoint chk_ and offline_ namespaces
  const result = Promise.all(keys.map(key => pendingTransfers.get(key))).then(work);
  const tail = result.then(() => {}, () => {});
  for (const key of keys) pendingTransfers.set(key, tail);
  try {
    return await result;
  } finally {
    for (const key of keys) {
      if (pendingTransfers.get(key) === tail) pendingTransfers.delete(key);
    }
  }
}

/** Reconcile an administrator's statement/receipt against server data. No bank calls. */
async function confirmTransfer(req: Request, res: Response) {
  const db = adminDb;
  if (!db || !settlementReady()) return res.status(503).json({ error: 'Ledger unavailable' });
  const actor = await requireUser(req);
  if (!actor) return res.status(401).json({ error: 'Sign-in required' });
  if (!(await isLedgerAdmin(actor))) return res.status(403).json({ error: 'Administrator access required' });
  const { sessionId, amountUsd, currency, bankReference, cashReceipt } = req.body || {};
  const method = bankReference !== undefined ? 'bank_wire' : 'manager_invoice';
  const reference = receipt(method === 'bank_wire' ? bankReference : cashReceipt);
  const amount = cents(amountUsd);
  if (!reference || (bankReference !== undefined && cashReceipt !== undefined) ||
      !(amount > 0) || currency !== 'USD' || typeof sessionId !== 'string' || !/^chk_[a-zA-Z0-9_]{6,60}$/.test(sessionId)) {
    return res.status(400).json({ error: 'Supply a session, USD amount and exactly one bank reference or cash receipt' });
  }
  const confirmationId = receiptId(reference);
  const audit = db.collection('auditLog').doc(confirmationId);
  const sessionRef = db.collection('paymentSessions').doc(sessionId);
  try {
    const result = await serializeTransfer(sessionId, confirmationId, () => db.runTransaction(async tx => {
      // Administrator access may have changed while this request was waiting.
      if (!(await isLedgerAdmin(actor, tx))) return 'forbidden';
      const [sessionDoc, proof, priorRefund] = await tx.getAll(sessionRef, audit, db.collection('offlineRefunds').doc(confirmationId));
      const session = sessionDoc.data();
      if (!session) return null;
      checkTransfer(session.paymentMethod === method && session.uid && cents(session.netAmountUsd) === amount &&
        (session.currency == null || session.currency === currency), 'Quote does not match receipt');
      if (proof.exists) {
        checkTransfer(proof.get('action') === 'confirm_transfer' && proof.get('currency') === currency &&
          proof.get('sessionId') === sessionId && proof.get('paymentMethod') === method &&
          proof.get('amount') === amountUsd && session.confirmationId === confirmationId && session.status === 'paid',
          'Reference already in use');
        return { state: 'escrow', duplicate: true };
      }
      checkTransfer(!priorRefund.exists && session.status === 'open', 'Receipt or session already used');
      const invoices = await tx.get(db.collection('invoices').where('paymentReference', '==', sessionId)
        .where('userId', '==', session.uid));
      checkTransfer(!invoices.empty, 'Waiting for invoices');
      checkTransfer(basketInWindow(sessionDoc, invoices.docs), 'Basket outside quote window');
      const registry = (await tx.get(db.doc('platformRegistries/commissions'))).data();
      const rates = { ...DEFAULT_COMMISSIONS_REGISTRY.verticalDefaults, ...registry?.verticalDefaults };
      const orders = new Set<string>();
      const pillars = new Set<string>();
      const bookings: FirebaseFirestore.DocumentReference[] = [];
      let total = 0;
      let gross = 0;
      for (const doc of invoices.docs) {
        const i = doc.data();
        checkTransfer(i.id === doc.id && i.payeeId !== session.uid && i.paymentMethod === method && i.status === 'unpaid' && !i.cancelledAt && !i.reviewRequired &&
          (!i.currencyCode || i.currencyCode === currency) && cents(i.amount) > 0 &&
          cents(i.platformCommission) + cents(i.providerPayout) === cents(i.amount) &&
          !orders.has(i.referenceId), 'Invoice requires review');
        orders.add(i.referenceId);
        const service = i.billingType === 'service';
        checkTransfer(service || i.billingType === 'rental', 'Unsupported invoice');
        const orderRef = db.collection(service ? 'serviceTickets' : 'bookings').doc(i.referenceId);
        const order = (await tx.get(orderRef)).data();
        checkTransfer(order && !order.cancelledAt && order.userId === session.uid && order.paymentReference === sessionId &&
          order.paymentMethod === method && (order.status === 'pending' || (service && order.status === 'assigned')) &&
          cents(service ? order.price : order.totalAmount) === cents(i.amount) &&
          (service ? order.providerOwnerId : order.stayOwnerId) === i.payeeId, 'Order unavailable or inconsistent');
        const listingId = service ? order.providerId : order.stayId;
        const sources = service ? ['serviceProviders', 'catalogOfferings'] : ['properties', 'stays', 'charters', 'catalogOfferings'];
        const snapshots = await tx.getAll(...sources.map(col => db.collection(col).doc(listingId)));
        const matches = snapshots.filter(s => s.exists);
        const listing = matches[0]?.data();
        checkTransfer(matches.length === 1 && listing && listing.approvalStatus === 'approved' && listing.ownerId &&
          listing.ownerId === i.payeeId, 'Listing or payee requires review');
        const col = matches[0].ref.parent.id;
        const qty = service ? (order.quantity ?? 1) : order.durationMonths;
        checkTransfer(Number.isSafeInteger(qty) && qty > 0 && (!service || qty <= 60), 'Invalid quantity');
        const base = cents(i.amount) + cents(i.discountAmount ?? 0);
        const override = listing.commissionOverridePct;
        let categoryPct: number | undefined;
        let vertical = service ? 'local_service' : 'experience_charter';
        if (col === 'properties' || col === 'stays') {
          vertical = rentalVertical(order.durationUnit ?? 'months', qty);
          const nightly = order.durationUnit === 'days';
          const unit = order.unitId ? (await tx.get(matches[0].ref.collection('unitTypes').doc(order.unitId))).data() : null;
          const rate = nightly ? unit?.pricePerNight ?? listing.minPricePerNight ?? listing.pricePerNight :
            unit?.pricePerMonth ?? listing.minPricePerMonth ?? listing.pricePerMonth;
          checkTransfer(rate > 0 && (!order.unitId || unit), 'Unverified accommodation rate');
          if (col === 'properties' && nightly) {
            const floor = minimumShortStayTotal({ checkInDate: order.checkInDate, nights: qty, baseNightlyRate: rate,
              rateCard: listing.rateCard, unitId: order.unitId, thbPerUsd: session.thbPerUsd });
            checkTransfer(floor > 0 && base >= cents(floor), 'Stay below server price floor');
          } else {
            checkTransfer(base === cents(Math.round(rate * qty)), 'Accommodation price changed');
          }
        } else {
          if (col === 'catalogOfferings') {
            checkTransfer(listing.verticalId !== 'restaurants', 'Restaurant requests are not payable');
            const category = (await tx.get(db.collection('catalogVerticals').doc(listing.verticalId))).data();
            checkTransfer(category?.isActive && (category.group === 'services') === service, 'Invalid catalog category');
            categoryPct = categoryCommissionPct(category.commissionRate);
          }
          if (col === 'charters' && order.guestsCount !== undefined) {
            checkTransfer(Number.isSafeInteger(order.guestsCount) && order.guestsCount > 0 &&
              order.guestsCount <= listing.capacity, 'Passenger count exceeds vessel capacity');
          }
          const price = col === 'charters' ? (qty >= 7 ? listing.pricePerWeek / 7 : listing.pricePerDay) : listing.priceAmount;
          if(order.childrenCount!==undefined){
            checkTransfer(!service&&col==='catalogOfferings'&&listing.destinationId&&order.guestsCount===qty,'Invalid family booking')
            const config=(await tx.get(db.collection('platformRegistries').doc('tour_programs_'+listing.destinationId))).data()?.payload?.programs?.[listingId]
            const total=childTotal(listing,qty,order.childrenCount,config)
            checkTransfer(total&&config.childUsd===order.childUsd&&config.maxAge===order.childMaxAge&&base===cents(total),'Child tariff changed')
          }else checkTransfer(base === cents(col==='charters'&&order.yachtRoute?exactRouteUsd(order.yachtRoute,session.thbPerUsd):Math.round(price * qty)), 'Listing price changed');
        }
        const partner = listing.partnerId ? (await tx.get(db.collection('partnerAccounts').doc(listing.partnerId))).data() : null;
        const accepted = acceptedCommissionPcts({ registryDefaultPct: rates[vertical], listingOverridePct: override, categoryPct,
          partnerOverridePct: partner?.status === 'approved' ? partner.commissionOverridePct : undefined }, issuedAt(i));
        pillars.add(service?'services':vertical==='experience_charter'?'experiences':'stays');
        checkTransfer(i.verticalKey === vertical && accepted.some(rate => i.platformCommission === commissionUsd(i.amount,rate,CENT_PRECISION)),
          'Commission mismatch');
        checkTransfer(!(await bookingRuleViolation(i as InvoiceDoc, tx)), 'Availability requires review');
        if (!service) {
          bookings.push(orderRef);
        }
        total += cents(i.amount);
        gross += base;
      }
      if(String(session.promoCode||'').split('+').includes('BUNDLE5'))checkTransfer(pillars.size>=2,'Bundle requires two distinct categories');
      checkTransfer(total === amount && gross === cents(session.grossAmountUsd), 'Invoice totals do not match quote');
      const at = FieldValue.serverTimestamp();
      tx.create(audit, { action: 'confirm_transfer', sessionId, invoiceIds: invoices.docs.map(d => d.id),
        amount: amountUsd, currency, reference, paymentMethod: method, by: actor.uid, at });
      for (const booking of bookings) tx.update(booking, { status: 'escrow', updatedAt: at });
      for (const invoice of invoices.docs) {
        tx.update(invoice.ref, { status: 'escrow', settledVia: method, confirmedAt: at,
          confirmedBy: actor.uid, confirmationId, currencyCode: currency, updatedAt: at });
        const id = 'pay_' + invoice.id;
        tx.create(db.collection('users').doc(session.uid).collection('notifications').doc(id), {
          id, kind: 'payment_escrow', titleRu: 'Платформа подтвердила получение оплаты',
          titleEn: 'Platform confirmed payment receipt', referenceId: invoice.get('referenceId'), read: false, createdAt: at,
        });
      }
      tx.update(sessionRef, { status: 'paid', paidVia: method, confirmationId, paidAt: at });
      return { state: 'escrow', duplicate: false };
    }));
    if (result === 'forbidden') return res.status(403).json({ error: 'Administrator access required' });
    return result ? res.json(result) : res.status(404).json({ error: 'Unknown session' });
  } catch (error) {
    if (error instanceof TransferConflict) return res.status(409).json({ error: error.message });
    return res.status(503).json({ error: 'Unable to reconcile payment' });
  }
}

async function offlineConfirmed(db: Firestore, inv: InvoiceDoc): Promise<boolean> {
  if (!inv.confirmationId || !inv.paymentReference || inv.settledVia !== inv.paymentMethod) return false;
  const proof = (await db.collection('auditLog').doc(inv.confirmationId).get()).data();
  return Boolean(proof && proof.action === 'confirm_transfer' && proof.sessionId === inv.paymentReference &&
    proof.paymentMethod === inv.paymentMethod && proof.currency === 'USD' && inv.currencyCode === proof.currency &&
    proof.by && proof.by === inv.confirmedBy && Array.isArray(proof.invoiceIds) && proof.invoiceIds.includes(inv.id));
}

export function registerLedgerRoutes(app: Express): void {
  app.get('/api/ledger/tour-seats/:id/:date',async(req,res)=>{
    res.set('Cache-Control','no-store');
    const {id,date}=req.params;
    if(!adminDb)return res.sendStatus(503);
    if(!/^[a-zA-Z0-9_-]{1,128}$/.test(id)||!stayRange(date,1,'days'))return res.sendStatus(400);
    try{
      if(!await requireUser(req))return res.sendStatus(401);
      const db=adminDb;
      const listing=await db.collection('catalogOfferings').doc(id).get();
      if(listing.get('approvalStatus')!=='approved'||listing.get('pricingUnit')!=='per_person')return res.sendStatus(404);
      const lock=await db.collection('inventoryLocks').doc(id.slice(0,80)+'__'+date).get();
      const remaining=lock.exists?0:(await poolUsage(db,listing,date)).remaining;
      return res.json({remaining});
    }catch{return res.sendStatus(503)}
  });
  app.get('/api/ledger/stripe-reviews', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (!adminDb) return res.sendStatus(503);
    const user = await requireUser(req);
    if (!user) return res.sendStatus(401);
    if (!(await isLedgerAdmin(user))) return res.sendStatus(403);
    const cursor = req.query.cursor;
    const reviews = adminDb.collection('stripeReviews');
    try {
      let query = reviews.orderBy('createdAt', 'desc').orderBy(FieldPath.documentId(), 'desc');
      if (cursor !== undefined) {
        if (typeof cursor !== 'string' || !/^evt_[a-zA-Z0-9_-]{1,200}$/.test(cursor)) return res.sendStatus(400);
        const last = await reviews.doc(cursor).get();
        if (!last.exists) return res.sendStatus(400);
        query = query.startAfter(last);
      }
      const {docs} = await query.limit(101).get();
      const items = docs.slice(0,100).map(row => {
        const {type,status,amountCents,currency,invoiceIds,sessionId,createdAt} = row.data();
        return {
          id:row.id,type,status,amountCents,currency,invoiceIds,sessionId,createdAt:createdAt.toDate().toISOString(),
          workflow:row.get('workflow') ?? 'new', mine:row.get('claimedBy') === user.uid,
          outcome:row.get('outcome'), reference:row.get('reference'),
          claimedAt:row.get('claimedAt')?.toDate().toISOString(),
          documentedAt:row.get('documentedAt')?.toDate().toISOString(),
        };
      });
      return res.json({items, nextCursor:docs.length > 100 ? items[99].id : null});
    } catch { return res.sendStatus(503); }
  });
  app.post('/api/ledger/confirm-transfer', confirmTransfer);
  app.get('/api/ledger/status', (_req, res) => {
    res.json({
      serverEnforced: process.env.NODE_ENV === 'production' ? settlementReady() : ledgerActive(),
      onlinePayments: process.env.NODE_ENV === 'production' && !settlementReady() ? 'disabled' : stripeKey() ? 'stripe' : simulatedPaymentsAllowed() ? 'simulated' : 'disabled',
      reason: ledgerActive() ? undefined : initError,
    });
  });

  // A redirect is not proof of payment. Reading this route never settles or changes an order.
  app.post('/api/ledger/checkout-status', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!adminDb) return res.sendStatus(503);
    const user = await requireUser(req);
    if (!user) return res.sendStatus(401);
    const id = String(req.body?.sessionId || '');
    if (!/^chk_[a-zA-Z0-9_]{6,60}$/.test(id)) return res.sendStatus(400);
    try {
      const session = await adminDb.collection('paymentSessions').doc(id).get();
      if (!session.exists || session.get('uid') !== user.uid || !session.get('stripeSessionId')) return res.sendStatus(404);
      if (session.get('reviewRequired')) return res.json({state:'review'});
      if (session.get('status') === 'open') return res.json({state:'pending'});
      const intent = session.get('stripePaymentIntent');
      if (session.get('status') !== 'paid' || !intent) return res.json({state:'review'});
      const receipt = await adminDb.collection('stripeReceipts').doc(intent).get();
      const invoices = await loadSessionInvoices(id, user.uid);
      const confirmed = receipt.get('sessionId') === id && invoices.length > 0 &&
        JSON.stringify(invoices.map(i => i.id).sort()) === JSON.stringify(receipt.get('invoiceIds')) &&
        invoices.every(i => ['escrow','paid'].includes(i.status) && !i.cancelledAt);
      return res.json({state:confirmed ? 'escrow' : 'review'});
    } catch { return res.sendStatus(503); }
  });

  app.post('/api/ledger/settle', async (req, res) => {
    if (!adminDb) return res.status(503).json({ error: 'Ledger not configured' });
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    const sessionId = String(req.body?.sessionId || '');
    if (!/^chk_[a-zA-Z0-9_]{6,60}$/.test(sessionId)) return res.status(400).json({ error: 'Invalid session' });
    try {
      return res.json(await settle(sessionId, user.uid));
    } catch (err) {
      console.error('settle failed');
      return res.status(500).json({ error: 'Settlement failed' });
    }
  });

  /** Creates a Stripe Checkout from the invoices stored in Firestore, never from client amounts. */
  app.post('/api/ledger/pay', async (req, res) => {
    const config = stripeConfig();
    if (!adminDb || !config || !settlementReady()) return res.status(503).json({ error: 'Online payments are not configured' });
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    const sessionId = String(req.body?.sessionId || '');
    if (!/^chk_[a-zA-Z0-9_]{6,60}$/.test(sessionId)) return res.status(400).json({ error: 'Invalid session' });
    // Recheck the server quote, commissions and availability even when the UI skipped /settle.
    const validation = await settle(sessionId, user.uid);
    if (validation.state !== 'awaiting_payment') {
      return res.status(validation.state === 'not_found' ? 404 : 409).json({ error: 'Session is not payable' });
    }
    const invoices = (await loadSessionInvoices(sessionId, user.uid)).filter((i) => i.status === 'unpaid');
    if (invoices.length === 0) return res.status(404).json({ error: 'Nothing to pay' });
    if (invoices.some((i) => (i as InvoiceDoc & { reviewRequired?: boolean }).reviewRequired)) {
      return res.status(409).json({ error: 'This reservation is waiting for a manager review before payment' });
    }
    const amountCents = invoices.reduce((sum, i) => sum + stripeAmountCents(i.amount), 0);
    const sessionRef = adminDb.collection('paymentSessions').doc(sessionId);
    const quote = await sessionRef.get();
    if (quote.get('uid') !== user.uid || quote.get('status') !== 'open' || quote.get('reviewRequired') ||
        !Number.isSafeInteger(amountCents) || stripeAmountCents(quote.get('netAmountUsd')) !== amountCents) {
      return res.status(409).json({ error: 'Invoice totals must match the open quote' });
    }
    const { origin, key } = config;
    const body = new URLSearchParams({
      mode: 'payment',
      success_url: `${origin}/?checkout=success&session_id=${sessionId}`,
      cancel_url: `${origin}/?checkout=cancelled&session_id=${sessionId}`,
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][product_data][name]': `One-Stop Abroad · ${invoices.length} item(s)`,
      'line_items[0][price_data][unit_amount]': String(amountCents),
      'line_items[0][quantity]': '1',
      'metadata[sessionId]': sessionId,
      'metadata[uid]': user.uid,
      'payment_intent_data[metadata][sessionId]': sessionId,
    });
    if (user.email) body.set('customer_email', user.email);
    try {
      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST', signal: AbortSignal.timeout(12_000),
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `checkout_${sessionId}` },
        body: body.toString(),
      });
      const json = (await stripeRes.json()) as { url?: string; id?: string };
      if (!stripeRes.ok || !json.url || !json.id || !/^cs_[a-zA-Z0-9_]+$/.test(json.id) ||
          !json.url.startsWith('https://checkout.stripe.com/')) {
        return res.status(502).json({ error: 'Checkout unavailable' });
      }
      const ids = invoices.map(i => i.id).sort();
      if (quote.get('stripeSessionId')) {
        if (quote.get('stripeSessionId') !== json.id || JSON.stringify(quote.get('stripeInvoiceIds')) !== JSON.stringify(ids)) {
          return res.status(409).json({ error: 'Checkout changed; reconciliation required' });
        }
      } else {
        await sessionRef.update({ stripeSessionId: json.id, stripeInvoiceIds: ids, updatedAt: FieldValue.serverTimestamp() },
          { lastUpdateTime: quote.updateTime! });
      }
      return res.json({ url: json.url });
    } catch {
      return res.status(503).json({ error: 'Checkout not confirmed. Retry the same reservation.' });
    }
  });

  /**
   * Administrator fetch of a developer's availability sheet by Google Sheets / Drive link.
   * The link is validated and every redirect re-checked (server/importFetch.ts); nothing is stored here,
   * the browser parses the file and shows the diff before anything is written.
   */
  app.post('/api/import/fetch', async (req, res) => {
    if (!adminDb) return res.status(503).json({ error: 'Server import is not configured', code: 'not_configured' });
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    if (!(await isLedgerAdmin(user))) return res.status(403).json({ error: 'Administrator access required' });
    try {
      const out = await fetchImportSource(String(req.body?.url || ''));
      return res.json({ kind: out.kind, contentType: out.contentType, base64: out.body.toString('base64') });
    } catch (err) {
      if (err instanceof ImportFetchError) return res.status(err.status).json({ error: err.code, code: err.code });
      console.warn('[import] fetch failed');
      return res.status(502).json({ error: 'upstream', code: 'upstream' });
    }
  });

  /**
   * Administrator refund of an escrowed invoice. Card payments are refunded through Stripe with an
   * idempotency key; other rails are marked for a manual transfer. The booking is cancelled and its
   * nights are released in the same write, and the action is recorded in `auditLog`.
   */
  app.post('/api/ledger/refund', async (req, res) => {
    if (!adminDb) return res.status(503).json({ error: 'Ledger not configured' });
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    if (!(await isLedgerAdmin(user))) return res.status(403).json({ error: 'Administrator access required' });
    const invoiceId = String(req.body?.invoiceId || '');
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(invoiceId)) return res.status(400).json({ error: 'Invalid invoice' });
    const db = adminDb;
    try {
      const invRef = db.collection('invoices').doc(invoiceId);
      const invSnap = await invRef.get();
      if (!invSnap.exists) return res.status(404).json({ error: 'Invoice not found' });
      const inv = invSnap.data() as InvoiceDoc;
      if (inv.status !== 'escrow') return res.status(409).json({ error: `Only an escrowed invoice can be refunded (status: ${inv.status})` });

      const sessionSnap = inv.paymentReference ? await db.collection('paymentSessions').doc(inv.paymentReference).get() : null;
      const paymentIntent = sessionSnap?.exists ? (sessionSnap.data()!.stripePaymentIntent as string | undefined) : undefined;
      const offline = offlineMethod(inv.paymentMethod);
      const reference = offline ? receipt(req.body?.refundReference) : null;
      if (offline && !reference) return res.status(400).json({ error: 'Refund document required' });
      const refundId = reference ? receiptId(reference) : null;
      if (offline && (paymentIntent || !(await offlineConfirmed(db, inv)) ||
          (await db.collection('auditLog').doc(refundId!).get()).exists)) {
        return res.status(409).json({ error: 'Check payment and refund references' });
      }
      const service = inv.billingType === 'service';
      const ticket = (offline || paymentIntent) && service ? await db.collection('serviceTickets').doc(inv.referenceId).get() : null;
      const resolved = ticket?.get('status') === 'completed' && inv.reviewRequired === false &&
        inv.serviceReviewResolvedAt?.toMillis?.() && ticket.get('acceptedInvoiceId') === invoiceId;
      if (ticket && ((!resolved && !['pending', 'assigned'].includes(ticket.get('status'))) ||
          ticket.get('paymentReference') !== inv.paymentReference || ticket.get('userId') !== inv.userId)) {
        return res.status(409).json({ error: 'Service is no longer refundable' });
      }
      // Validate before any provider call. Keep the original snapshot version
      // through the final batch so a concurrent change cannot be overwritten.
      const bookingRef = db.collection('bookings').doc(inv.referenceId);
      const bookingSnap = service ? null : await bookingRef.get();
      if (!service && (!inv.paymentReference || !inv.userId || bookingSnap?.get('status') !== 'escrow' ||
          bookingSnap.get('paymentReference') !== inv.paymentReference || bookingSnap.get('userId') !== inv.userId)) {
        return res.status(409).json({ error: 'Booking is no longer refundable' });
      }
      let mode: 'stripe' | 'manual' = 'manual';
      let version = invSnap.updateTime!;
      let stripeRefundId: string | undefined;
      if (invSnap.get('stripeReviewId') || (paymentIntent && sessionSnap?.get('reviewRequired'))) {
        return res.status(409).json({error:'Stripe reconciliation required before refund'});
      }
      if (!paymentIntent && (invSnap.get('settledVia') === 'stripe' || invSnap.get('refundStartedAt'))) {
        return res.status(409).json({error:'Stripe reconciliation required'});
      }
      if (paymentIntent) {
        const key = stripeKey();
        if (!key) return res.status(503).json({ error: 'Stripe is not configured; cannot refund a card payment' });
        const amount = stripeAmountCents(inv.amount);
        if (!Number.isFinite(amount)) return res.status(409).json({error:'Invalid refund amount'});
        const prior = invSnap.get('stripeRefundId');
        const started = invSnap.get('refundStartedAt');
        // Reserve the invoice before Stripe. Concurrent release uses the same version precondition.
        if (!started) {
          const lock = await invRef.update({refundStartedAt: FieldValue.serverTimestamp()}, {lastUpdateTime:version});
          version = lock.writeTime;
        } else if (!prior && Date.now() - started.toMillis() >= 23 * 3600_000) {
          return res.status(409).json({error:'Reconcile the original refund in Stripe before retrying'});
        }
        const url = 'https://api.stripe.com/v1/refunds';
        const auth = {Authorization: 'Bearer ' + key};
        const stripeRes = prior
          ? await fetch(url + '/' + encodeURIComponent(prior), {headers:auth, signal:AbortSignal.timeout(12000)})
          : await fetch(url, {
              method:'POST', signal:AbortSignal.timeout(12000),
              headers:{...auth, 'Content-Type':'application/x-www-form-urlencoded','Idempotency-Key':'refund_' + invoiceId},
              body:new URLSearchParams({payment_intent:paymentIntent, amount:String(amount),'metadata[invoiceId]':invoiceId}).toString(),
            });
        const proof = stripeRes.ok ? refundProof(await stripeRes.json(), paymentIntent, amount, invoiceId) : null;
        if (!proof || (prior && proof.id !== prior)) return res.status(502).json({error:'Stripe refund requires reconciliation'});
        stripeRefundId = proof.id;
        if (!prior) {
          const saved = await invRef.update({stripeRefundId}, {lastUpdateTime:version});
          version = saved.writeTime;
        }
        if (!proof.confirmed) return res.status(409).json({error:'Stripe refund not confirmed. Check the refund status before retrying.'});
        mode = 'stripe';
      }

      const locks = service ? null : await db.collection('inventoryLocks').where('bookingId', '==', inv.referenceId).get();
      const batch = db.batch();
      if (ticket) batch.update(ticket.ref, { ...(resolved ? { refundedAt: FieldValue.serverTimestamp() } : { status: 'cancelled' }), updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: ticket.updateTime! });
      if (refundId) {
        // Reserve the same reference namespace as receipts, even on simultaneous requests.
        const marker = { invoiceId, by: user.uid, at: FieldValue.serverTimestamp() };
        batch.create(db.collection('offlineRefunds').doc(refundId), marker);
        batch.create(db.collection('auditLog').doc(refundId), { ...marker, action: 'reserve_refund_reference' });
      }
      batch.update(invRef, {
        ...(refundId ? { refundConfirmationId: refundId } : {}),
        status: 'refunded',
        refundMode: mode,
        refundedAtText: new Date().toISOString().slice(0, 10),
        refundedBy: user.uid,
        updatedAt: FieldValue.serverTimestamp(),
      }, { lastUpdateTime: version });
      if (bookingSnap?.exists && !['completed', 'cancelled'].includes(bookingSnap.data()!.status)) {
        batch.update(bookingRef, { status: 'cancelled', cancellationReason: 'Refunded by administrator', updatedAt: FieldValue.serverTimestamp() }, { lastUpdateTime: bookingSnap.updateTime! });
      }
      locks?.docs.forEach((l) => batch.delete(l.ref, { lastUpdateTime: l.updateTime }));
      batch.set(db.collection('auditLog').doc(`refund_${invoiceId}`), {
        action: 'refund',
        ...(stripeRefundId ? {stripeRefundId} : {}),
        ...(reference ? { reference, paymentMethod: inv.paymentMethod, currency: 'USD' } : {}),
        invoiceId,
        amount: inv.amount,
        mode,
        by: user.uid,
        at: FieldValue.serverTimestamp(),
      });
      batch.set(db.collection('users').doc(inv.userId).collection('notifications').doc(`refund_${invoiceId}`), {
        id: `refund_${invoiceId}`,
        kind: 'payment_refunded',
        titleRu: 'Платёж возвращён',
        titleEn: 'Payment refunded',
        referenceId: inv.referenceId,
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
      await batch.commit();
      return res.json({ refunded: true, mode });
    } catch (err) {
      if ([6, 9].includes((err as {code?: number}).code ?? 0)) {
        return res.status(409).json({ error: 'Invoice or inventory changed; reconcile before retrying' });
      }
      console.error('refund failed');
      return res.status(500).json({ error: 'Refund failed' });
    }
  });

  /**
   * Releases escrowed funds to the partner. Only the paying guest (confirming the stay or service)
   * or an administrator may release; the partner cannot release their own funds. The release
   * creates a `payouts/{invoiceId}` record in state `queued`: the money itself is moved by the
   * payout run (manual bank transfer today; Stripe Connect when the partner is onboarded).
   */
  app.post('/api/ledger/release', async (req, res) => {
    if (!adminDb) return res.status(503).json({ error: 'Ledger not configured' });
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    const invoiceId = String(req.body?.invoiceId || '');
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(invoiceId)) return res.status(400).json({ error: 'Invalid invoice' });
    const db = adminDb;
    try {
      const invRef = db.collection('invoices').doc(invoiceId);
      const invSnap = await invRef.get();
      if (!invSnap.exists) return res.status(404).json({ error: 'Invoice not found' });
      const inv = invSnap.data() as InvoiceDoc & { payeeId?: string };
      const admin = await isLedgerAdmin(user);
      if (invSnap.get('stripeReviewId')) return res.status(409).json({error:'Stripe reconciliation required'});
      if (invSnap.get('refundStartedAt')) return res.status(409).json({error:'Refund in progress'});
      // Company listings have no supplier to pay, so the platform owner may close them alone, explicitly.
      const own = inv.payeeId === user.uid;
      if (own) {
        if (req.body?.companyOwned !== true || inv.userId === user.uid || user.uid !== await ownerUid()) return res.status(403).json({ error: 'Cannot release your own payout' });
        if (!(await companyListing(db, invSnap.data()!, user.uid))) return res.status(409).json({ error: 'This listing is linked to a partner' });
        if (inv.status === 'paid') {
          return await retainPayout(db, user.uid, invoiceId) ? res.json({ released: true, retained: true }) : res.status(409).json({ error: 'Payout cannot be closed now' });
        }
      }
      if (!admin && inv.userId !== user.uid) return res.status(403).json({ error: 'Only the payer or an administrator can release funds' });
      if (inv.status !== 'escrow') return res.status(409).json({ error: `Only an escrowed invoice can be released (status: ${inv.status})` });
      if ((inv as { reviewRequired?: boolean }).reviewRequired) return res.status(409).json({ error: 'Invoice is under review' });
      if (invSnap.get('settledVia') === 'stripe') {
        const service = inv.billingType === 'service';
        const work = (await db.collection(service ? 'serviceTickets' : 'bookings').doc(inv.referenceId).get()).data();
        if (work?.status !== 'completed' || work.userId !== inv.userId ||
            !inv.paymentReference || work.paymentReference !== inv.paymentReference ||
            (service ? work.acceptedInvoiceId !== invoiceId : work.stayOwnerId !== inv.payeeId) ||
            work.fulfilledBy !== inv.payeeId || !work.fulfilledAt?.toMillis?.()) {
          return res.status(409).json({error:'Completion required before payout'});
        }
      }
      if (offlineMethod(inv.paymentMethod)) {
        const service = inv.billingType === 'service';
        const work = (await db.collection(service ? 'serviceTickets' : 'bookings').doc(inv.referenceId).get()).data();
        if (!(await offlineConfirmed(db, inv)) || !work || work.status !== 'completed' ||
            work.userId !== inv.userId || work.paymentReference !== inv.paymentReference ||
            work.fulfilledBy !== inv.payeeId || !work.fulfilledAt?.toMillis?.() ||
            (service ? work.acceptedInvoiceId !== invoiceId || work.providerOwnerId !== inv.payeeId : work.stayOwnerId !== inv.payeeId)) {
          return res.status(409).json({ error: 'Payment and fulfillment confirmation required' });
        }
      }
      const payout = Number(inv.providerPayout);
      if (!Number.isFinite(payout) || payout < 0 || payout > Number(inv.amount)) return res.status(409).json({ error: 'Invoice has no valid payout amount' });

      const batch = db.batch();
      batch.update(invRef, {
        status: 'paid',
        paidAtText: new Date().toISOString().slice(0, 10),
        releasedBy: user.uid,
        updatedAt: FieldValue.serverTimestamp(),
      }, { lastUpdateTime: invSnap.updateTime! });
      batch.create(db.collection('payouts').doc(invoiceId), {
        id: invoiceId,
        invoiceId,
        payeeId: inv.payeeId || null,
        amountUsd: payout,
        platformCommission: inv.platformCommission ?? null,
        status: 'queued',
        createdAt: FieldValue.serverTimestamp(),
      });
      batch.set(db.collection('auditLog').doc(`release_${invoiceId}`), {
        action: 'release',
        invoiceId,
        amount: inv.amount,
        payout,
        by: user.uid,
        at: FieldValue.serverTimestamp(),
      });
      if (inv.payeeId && !own) {
        batch.set(db.collection('users').doc(inv.payeeId).collection('notifications').doc(`payout_${invoiceId}`), {
          id: `payout_${invoiceId}`,
          kind: 'payout_queued',
          titleRu: 'Выплата поставлена в очередь',
          titleEn: 'Payout queued',
          referenceId: inv.referenceId,
          read: false,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();
      // A separate step with its own checks. If it cannot finish, the payout stays queued and can be closed later.
      if (own) return res.json({ released: true, payoutUsd: payout, retained: await retainPayout(db, user.uid, invoiceId).catch(() => false) });
      return res.json({ released: true, payoutUsd: payout });
    } catch (err) {
      if ([6, 9].includes((err as {code?: number}).code ?? 0)) {
        return res.status(409).json({ error: 'Invoice or inventory changed; reconcile before retrying' });
      }
      console.error('release failed');
      return res.status(500).json({ error: 'Release failed' });
    }
  });
}

/** Administrators are documents in `admins/{uid}`, plus any email listed in ADMIN_EMAILS. */
export async function isLedgerAdmin(user: { uid: string; email?: string }, tx?: FirebaseFirestore.Transaction): Promise<boolean> {
  const ref = adminDb!.collection('admins').doc(user.uid);
  const role = await (tx ? tx.get(ref) : ref.get());
  if (role.exists) return role.get('active') !== false;
  // Same bootstrap administrator as firestore.rules; further admins are `admins/{uid}` or ADMIN_EMAILS.
  const listed = [BOOTSTRAPPED_ADMIN_EMAIL, ...(process.env.ADMIN_EMAILS || '').split(',')]
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(user.email && listed.includes(user.email.toLowerCase()));
}

/** The platform owner: the bootstrap administrator, and only while the admin record is active. */
export async function isPlatformOwner(user: { uid: string; email?: string }, tx?: FirebaseFirestore.Transaction): Promise<boolean> {
  return user.email === BOOTSTRAPPED_ADMIN_EMAIL && isLedgerAdmin(user, tx);
}

/** Writes one in-app notification; deterministic ids make retries idempotent. */
async function notify(uid: string | undefined, id: string, note: Record<string, unknown>): Promise<void> {
  if (!adminDb || !uid) return;
  // Replaying a snapshot must not reopen an already-read alert.
  try {
    await adminDb.collection('users').doc(uid).collection('notifications').doc(id).create(
      { id, read: false, createdAt: FieldValue.serverTimestamp(), ...note }
    );
  } catch (error) {
    if ((error as {code?:number}).code !== 6) throw error;
  }
}

/**
 * Tells owners about new bookings and both sides of a case about new messages.
 * Only reacts to changes after startup, so a restart never replays old events.
 */
function startNotifier(): void {
  if (!adminDb) return;
  const since = new Date();
  void recoverIncoming(adminDb, since)
    .then(() => drainInbox(adminDb!))
    .catch(() => console.warn('[ledger] CRM recovery pending'));
  adminDb.collection('bookings').where('createdAt', '>=', since).onSnapshot(
    (snap) => {
      for (const ch of snap.docChanges()) {
        if (ch.type !== 'added') continue;
        const b = ch.doc.data() as { stayOwnerId?: string; userId?: string; stayTitle?: string; title?: string };
        if (!b.stayOwnerId || b.stayOwnerId === b.userId) continue;
        const name = b.stayTitle || b.title || '';
        notify(b.stayOwnerId, `bk_${ch.doc.id}`, {
          kind: 'booking_new', referenceId: ch.doc.id,
          titleRu: 'Новое бронирование', titleEn: 'New booking',
          bodyRu: name, bodyEn: name,
        }).catch(() => undefined);
      }
    },
    (err) => console.warn('[ledger] booking notifier stopped:')
  );
  const seenCounts = new Map<string, number>();
  adminDb.collection('enquiries').where('updatedAt', '>=', since).onSnapshot(
    (snap) => {
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') continue;
        const e = ch.doc.data() as {
          userId?: string; targetOwnerId?: string; subjectTitle?: string;
          messages?: Array<{ senderRole?: string; text?: string }>;
        };
        const count = e.messages?.length || 0;
        const prev = seenCounts.get(ch.doc.id);
        seenCounts.set(ch.doc.id, count);
        // A fast follow-up can arrive before the first snapshot. Intake is
        // keyed by enquiry ID, independent of the number of messages.
        const resort = ch.doc.get('enquiryType')==='booking_inquiry' &&
          ch.doc.get('propertyId')==='layantara-villa-resort';
        if (prev === undefined && needsTeam(e)) {
          const db=adminDb!;
          void ownerUid().then(owner=>registerIncoming(db,ch.doc.id,owner))
            .then(()=>drainInbox(db,ch.doc.id)).catch(()=>console.warn('CRM intake pending'));
        }
        if (prev === undefined && count <= 1) {
          if(resort) continue;
          notify(e.targetOwnerId, `enq_${ch.doc.id}`, {
            kind: 'enquiry_new', referenceId: ch.doc.id,
            titleRu: 'Новая заявка', titleEn: 'New request', bodyRu: 'Откройте обращение', bodyEn: 'Open request',
          }).catch(() => undefined);
          continue;
        }
        if (prev !== undefined && count <= prev) continue;
        const last = e.messages?.[count - 1] as { senderRole?: string; text?: string; sentAtText?: string } | undefined;
        // A case first seen after startup: only a message sent today is news, not a status edit.
        if (prev === undefined && last?.sentAtText !== new Date().toISOString().slice(0, 10)) continue;
        if (last && last.senderRole !== 'client') void markAnswered(adminDb!, ch.doc.id, 'crm').catch(() => console.warn('[lead desk] reply not recorded'));
        const recipient = last?.senderRole === 'client' ? e.targetOwnerId : e.userId;
        // Initial intake already creates the operator bell. Follow-ups on host
        // threads have no supplier recipient and need the verified CRM operator.
        const followUp = !recipient && last?.senderRole === 'client' && propertyConversation(ch.doc.get('enquiryType'))
          ? propertyOperator(adminDb!, e.userId)
          : Promise.resolve(recipient);
        // Every customer follow-up also reaches the platform owner's phone.
        if (last?.senderRole === 'client') void Promise.all([followUp, ownerUid()]).then(([uid, owner]) => owner === e.userId ? undefined
          : queueAlert(adminDb!, ownerUid, {kind: 'message', ref: ch.doc.id, once: `${ch.doc.id}:${count}`, desk: 'admin',
            destinationId: ch.doc.get('destinationId'), bell: uid !== owner}))
          .catch(() => console.warn('[owner alerts] message pending'));
        void followUp.then(uid => notify(uid, `msg_${ch.doc.id}_${count}`, {
          kind: 'enquiry_message', referenceId: ch.doc.id,
          titleRu: 'Новое сообщение', titleEn: 'New message',
          bodyRu: 'Откройте переписку', bodyEn: 'Open conversation',
        })).catch(() => undefined);
      }
    },
    (err) => console.warn('[ledger] enquiry notifier stopped:')
  );
}

const LEDGER_RETRY_MS = 60_000;

/** Resolves once the database confirms the flag. While it cannot, for example over its daily quota, payments stay closed and this keeps trying. */
export async function startLedger(): Promise<void> {
  if (!initLedger()) {
    console.warn(`[ledger] client mode: ${initError}. Payments are not server-enforced.`);
    return;
  }
  while (!enforcementConfirmed) {
    try {
      await adminDb!.collection('appMeta').doc('ledger').set(
        { serverEnforced: true, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
      enforcementConfirmed = true;
      console.log('[ledger] server-enforced settlement is active');
    } catch (err) {
      console.error('[ledger] could not publish ledger flag, retrying');
      await new Promise(resolve => setTimeout(resolve, LEDGER_RETRY_MS));
    }
  }
  startNotifier();
  void startOwnerAlerts(adminDb!, ownerUid).catch(() => console.warn('[owner alerts] not started'));
  setInterval(() => sweepExpiredHolds(adminDb!).catch((e) => console.warn('[ledger] sweep failed')), 5 * 60_000);
}
