import { FieldPath, type Firestore, type Transaction, type DocumentSnapshot, type DocumentReference } from 'firebase-admin/firestore';
import { DEFAULT_COMMISSIONS_REGISTRY } from '../src/utils/platformRegistries';
import { acceptedCommissionPcts, categoryCommissionPct, commissionIsSufficient, issuedAt, rentalVertical } from '../src/domain/pricing';

const ID = /^[a-zA-Z0-9_-]{1,128}$/;
type OrderInvoice = {
  id: string;
  userId: string;
  payeeId?: string;
  destinationId?: string;
  amount: number;
  referenceId: string;
  billingType: string;
  paymentMethod?: string;
  paymentReference?: string;
  currencyCode?: string;
  platformCommission?: number;
  providerPayout?: number;
  verticalKey?: string;
  partnerId?: string;
  status: string;
  cancelledAt?: unknown;
  reviewRequired?: boolean;
};

/** All validation errors deliberately produce the same client-safe result. */
export class OrderBindingError extends Error {}

function fail(): never { throw new OrderBindingError('Order requires manual review'); }
function exact(a: unknown, b: unknown): void { if (a !== b) fail(); }
function id(value: unknown): string { if (typeof value !== 'string' || !ID.test(value)) fail(); return value; }
function cents(value: unknown): number { const n = Math.round(Number(value) * 100); if (!Number.isSafeInteger(n) || n < 0) fail(); return n; }

/** Numeric aggregates use fixed-size pages, never a full collection scan. */
export async function readExactCount(query: FirebaseFirestore.Query): Promise<number> {
  let count = 0;
  let cursor: DocumentSnapshot | undefined;
  for (;;) {
    const base = query.orderBy(FieldPath.documentId()).limit(101);
    const page = await (cursor ? base.startAfter(cursor) : base).get();
    count += page.docs.length;
    if (count > 100 || page.docs.length < 101) return count;
    cursor = page.docs[page.docs.length - 1];
  }
}

export interface BindingReader { get(ref: DocumentReference): Promise<DocumentSnapshot>; }

export const dbReader = (_db: Firestore): BindingReader => ({ get: ref => ref.get() as Promise<DocumentSnapshot> });
export const txReader = (tx: Transaction): BindingReader => ({ get: ref => tx.get(ref) as Promise<DocumentSnapshot> });

async function readUnique(reader: BindingReader, refs: DocumentReference[]): Promise<DocumentSnapshot> {
  const snapshots = await Promise.all(refs.map(ref => reader.get(ref)));
  const found = snapshots.filter(s => s.exists);
  if (found.length !== 1) fail();
  return found[0];
}

function approved(snapshot: DocumentSnapshot): FirebaseFirestore.DocumentData {
  const d = snapshot.data();
  if (!d || d.approvalStatus !== 'approved' || typeof d.ownerId !== 'string' || typeof d.destinationId !== 'string') fail();
  return d;
}

/**
 * Verify invoice -> pending order -> exactly one approved listing before ANY money transition.
 * Both the initial settlement checks and the write transaction use this function. All reads are
 * authoritative get()/transaction.get(), not eventually consistent queries. Client-supplied
 * owner, destination, payee, reference and split values cannot be substituted for canonical data.
 */
export async function verifyOrderBinding(db: Firestore, invoice: OrderInvoice, session: {
  uid: string | null; paymentMethod: string; netAmountUsd: number; thbPerUsd?: number; sessionId?: string;
}, read: BindingReader = dbReader(db), options: { requirePending?: boolean } = {}): Promise<void> {
  try {
    exact(id(invoice.id), invoice.id);
    exact(id(invoice.referenceId), invoice.referenceId);
    exact(invoice.status, 'unpaid');
    if (invoice.cancelledAt || invoice.reviewRequired || !session.uid) fail();
    exact(invoice.userId, session.uid);
    const payee = id(invoice.payeeId);
    const destination = id(invoice.destinationId);
    exact(invoice.paymentMethod, session.paymentMethod);
    // The invoice must belong to this payment session, never to another checkout.
    if (typeof invoice.paymentReference !== 'string' || !invoice.paymentReference) fail();
    if (session.sessionId !== undefined) exact(invoice.paymentReference, session.sessionId);
    exact(invoice.currencyCode ?? 'USD', 'USD');
    const amount = cents(invoice.amount);
    if (!amount) fail();
    const service = invoice.billingType === 'service';
    if (!service && invoice.billingType !== 'rental') fail();
    const orderRef = db.collection(service ? 'serviceTickets' : 'bookings').doc(invoice.referenceId);
    const orderSnap = await read.get(orderRef);
    if (!orderSnap.exists) fail();
    const order = orderSnap.data()!;
    exact(order.id, invoice.referenceId);
    exact(order.userId, session.uid);
    exact(order.paymentReference, invoice.paymentReference);
    exact(order.paymentMethod, session.paymentMethod);
    if (order.cancelledAt || order.directOrderId || order.reviewRequired) fail();
    if (options.requirePending !== false) exact(order.status, 'pending');
    const listingId = id(service ? order.providerId : order.stayId);
    exact(service ? order.providerOwnerId : order.stayOwnerId, payee);
    exact(order.destinationId, destination);
    exact(cents(service ? order.price : order.totalAmount), amount);
    const sources = service ? ['serviceProviders', 'catalogOfferings'] : ['properties', 'stays', 'charters', 'catalogOfferings'];
    const listingSnap = await readUnique(read, sources.map(col => db.collection(col).doc(listingId)));
    const listing = approved(listingSnap);
    exact(listing.id, listingId);
    exact(listing.ownerId, payee);
    exact(listing.destinationId, destination);
    const col = listingSnap.ref.parent.id;
    const qty = service ? Number(order.quantity ?? 1) : Number(order.durationMonths);
    const maxQuantity = service || (order.durationUnit === 'days' && col !== 'stays') ? 60 : 180;
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > maxQuantity) fail();
    if (!service && order.unitId !== undefined) {
      // Unit-level price cards are verified against server price floors elsewhere (priceFloorFor).
    } else if (!service && (col === 'properties' || col === 'stays')) {
      const nightly = order.durationUnit === 'days';
      if (col === 'properties' && !nightly) fail();
      const rate = Number(nightly ? listing.minPricePerNight ?? listing.pricePerNight : listing.minPricePerMonth ?? listing.pricePerMonth);
      if (!(rate > 0)) fail();
      const base = cents(Number(invoice.amount) + Number((invoice as OrderInvoice & { discountAmount?: number }).discountAmount ?? 0));
      const gross = cents(Math.round(rate * qty));
      if (col === 'stays' && nightly) exact(base, gross);
      else if (base < Math.floor(gross * 0.6) || base > gross) fail();
      exact(cents(order.monthlyRate), cents(rate));
    } else {
      const rate = Number(col === 'charters' ? (qty >= 7 ? listing.pricePerWeek / 7 : listing.pricePerDay) : listing.priceAmount);
      if (!(rate > 0)) fail();
      const base = cents(Number(invoice.amount) + Number((invoice as OrderInvoice & { discountAmount?: number }).discountAmount ?? 0));
      const gross = cents(Math.round(rate * qty));
      if (base < Math.floor(gross * 0.6) || base > gross) fail();
    }
    let categoryPct: number | undefined;
    if (col === 'catalogOfferings') {
      const vertical = await read.get(db.collection('catalogVerticals').doc(id(listing.verticalId)));
      if (!vertical.exists || !vertical.get('isActive')) fail();
      exact(vertical.get('group') === 'services', service);
      categoryPct = categoryCommissionPct(vertical.get('commissionRate'));
    }
    let expectedVertical: string;
    if (service) expectedVertical = 'local_service';
    else if (col === 'properties' || col === 'stays') expectedVertical = rentalVertical(order.durationUnit, qty);
    else expectedVertical = 'experience_charter';
    exact(invoice.verticalKey, expectedVertical);
    if (invoice.providerPayout === undefined || typeof invoice.platformCommission !== 'number') fail();
    exact(cents(invoice.platformCommission) + cents(invoice.providerPayout), amount);
    // Experiences price their commission from a registry the server cannot verify (same rule as
    // commissionViolation): only the split is checked. Rentals and services are fully canonical.
    if (expectedVertical === 'experience_charter') return;
    const registry = await read.get(db.collection('platformRegistries').doc('commissions'));
    if (registry.exists && !(registry.get('verticalDefaults')?.[expectedVertical] >= 0)) fail();
    const defaults = { ...DEFAULT_COMMISSIONS_REGISTRY.verticalDefaults, ...(registry.data()?.verticalDefaults || {}) };
    let partnerOverride: unknown;
    if (invoice.partnerId) {
      const partner = await read.get(db.collection('partnerAccounts').doc(id(invoice.partnerId)));
      if (!partner.exists || partner.get('status') !== 'approved') fail();
      exact(listing.partnerId, invoice.partnerId);
      partnerOverride = partner.get('commissionOverridePct');
    } else {
      exact(listing.partnerId, undefined);
    }
    const ratePct = Math.min(...acceptedCommissionPcts({ registryDefaultPct: defaults[expectedVertical], categoryPct, partnerOverridePct: partnerOverride, listingOverridePct: listing.commissionOverridePct }, issuedAt(invoice)));
    if (!commissionIsSufficient({ amount: Number(invoice.amount), platformCommission: invoice.platformCommission, ratePct })) fail();
  } catch {
    // Never leak storage paths, snapshots or attacker-supplied identifiers into HTTP errors.
    throw new OrderBindingError('Order requires manual review');
  }
}
