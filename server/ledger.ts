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
import type { Express, Request, Response } from 'express';
import express from 'express';
import { cert, getApps, initializeApp, applicationDefault, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { minAllowedStayDays, rangesOverlap, stayRange } from '../src/domain/realEstate';

type PaymentMethod = 'card' | 'promptpay_qr' | 'apple_pay' | 'bank_wire' | 'manager_invoice';
const ONLINE_METHODS: PaymentMethod[] = ['card', 'apple_pay'];
const HOLD_MINUTES = 30;
const MAX_DISCOUNT_RATIO = 0.4;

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
        : process.env.GOOGLE_APPLICATION_CREDENTIALS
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
    initError = (err as Error).message;
    adminDb = null;
    return false;
  }
}

export function ledgerActive(): boolean {
  return Boolean(adminDb);
}

async function requireUser(req: Request): Promise<{ uid: string; email?: string } | null> {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token || !adminApp) return null;
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    if (!decoded.email_verified) return null;
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    return null;
  }
}

function stripeKey(): string | null {
  const k = process.env.STRIPE_SECRET_KEY;
  return k && k.startsWith('sk_') ? k : null;
}

function simulatedPaymentsAllowed(): boolean {
  if (process.env.ALLOW_SIMULATED_PAYMENTS === 'true') return true;
  if (process.env.ALLOW_SIMULATED_PAYMENTS === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

/** Called by /api/payments/session when the ledger is active: the server keeps the quote. */
export async function recordPaymentSession(session: {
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
  id: string;
  userId: string;
  amount: number;
  status: string;
  referenceId: string;
  billingType: string;
  paymentMethod?: string;
  paymentReference?: string;
  discountAmount?: number;
}

/**
 * Recomputes a price floor from the listing itself. A client can choose dates and quantities,
 * but cannot pay less than the listed rate minus the maximum promo allowance.
 */
async function priceFloorFor(inv: InvoiceDoc): Promise<number | null> {
  if (!adminDb) return null;
  const db = adminDb;
  const bookingSnap = await db.collection('bookings').doc(inv.referenceId).get();
  if (bookingSnap.exists) {
    const b = bookingSnap.data() as { stayId: string; durationMonths: number; durationUnit?: string; monthlyRate: number };
    const units = Math.max(1, Number(b.durationMonths) || 1);
    const lookups: Array<[string, (d: FirebaseFirestore.DocumentData) => number | null]> = [
      ['stays', (d) => (b.durationUnit === 'days' ? d.pricePerNight : d.pricePerMonth) ?? null],
      ['charters', (d) => d.pricePerDay ?? null],
      ['catalogOfferings', (d) => d.priceAmount ?? null],
      // Complex units carry seasonal calendars; the booked unit rate is checked against itself.
      ['properties', () => Number(b.monthlyRate) || null],
    ];
    for (const [col, rateOf] of lookups) {
      const snap = await db.collection(col).doc(b.stayId).get();
      if (snap.exists) {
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
async function bookingRuleViolation(inv: InvoiceDoc): Promise<string | null> {
  const db = adminDb!;
  const snap = await db.collection('bookings').doc(inv.referenceId).get();
  if (!snap.exists) return null;
  const b = snap.data() as {
    stayId?: string;
    unitId?: string;
    checkInDate?: string;
    durationMonths?: number;
    durationUnit?: 'months' | 'days';
  };
  if (!b.stayId) return null;
  const propertySnap = await db.collection('properties').doc(b.stayId).get();
  if (!propertySnap.exists) return null;

  const range = stayRange(b.checkInDate || '', Number(b.durationMonths) || 0, b.durationUnit === 'days' ? 'days' : 'months');
  if (!range) return null;
  const minDays = minAllowedStayDays(propertySnap.data()!.legal);
  if (range.days < minDays) return `Stay is shorter than the ${minDays}-day minimum for this property`;

  if (b.unitId) {
    const unitSnap = await db.collection('properties').doc(b.stayId).collection('unitTypes').doc(b.unitId).get();
    const capacity = Math.max(1, Number(unitSnap.data()?.availableCount) || 1);
    const others = await db
      .collection('bookings')
      .where('stayId', '==', b.stayId)
      .where('unitId', '==', b.unitId)
      .where('status', 'in', ['pending', 'escrow', 'active'])
      .limit(500)
      .get();
    const overlapping = others.docs.filter((d) => {
      if (d.id === inv.referenceId) return false;
      const o = d.data() as { checkInDate?: string; durationMonths?: number; durationUnit?: 'months' | 'days' };
      const r = stayRange(o.checkInDate || '', Number(o.durationMonths) || 0, o.durationUnit === 'days' ? 'days' : 'months');
      return r ? rangesOverlap(range, r) : false;
    }).length;
    if (overlapping + 1 > capacity) return 'No units left for these dates';
  }
  return null;
}

type SettleState = 'escrow' | 'awaiting_payment' | 'awaiting_transfer' | 'incomplete' | 'review' | 'not_found';

async function loadSessionInvoices(sessionId: string, uid: string) {
  const snap = await adminDb!
    .collection('invoices')
    .where('paymentReference', '==', sessionId)
    .where('userId', '==', uid)
    .limit(20)
    .get();
  return snap.docs.map((d) => d.data() as InvoiceDoc);
}

async function moveToEscrow(invoices: InvoiceDoc[], sessionId: string, via: string): Promise<void> {
  const db = adminDb!;
  const batch = db.batch();
  for (const inv of invoices) {
    if (inv.status !== 'unpaid') continue;
    batch.update(db.collection('invoices').doc(inv.id), {
      status: 'escrow',
      settledVia: via,
      updatedAt: FieldValue.serverTimestamp(),
    });
    const bookingRef = db.collection('bookings').doc(inv.referenceId);
    const bookingSnap = await bookingRef.get();
    if (bookingSnap.exists && bookingSnap.data()!.status === 'pending') {
      batch.update(bookingRef, { status: 'escrow', updatedAt: FieldValue.serverTimestamp() });
    }
    batch.set(
      db.collection('users').doc(inv.userId).collection('notifications').doc(`pay_${inv.id}`),
      {
        id: `pay_${inv.id}`,
        kind: 'payment_escrow',
        titleRu: 'Оплата получена и защищена',
        titleEn: 'Payment received and held in escrow',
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
  });
  await batch.commit();
}

async function settle(sessionId: string, uid: string): Promise<{ state: SettleState; message?: string }> {
  const db = adminDb!;
  const sessionSnap = await db.collection('paymentSessions').doc(sessionId).get();
  if (!sessionSnap.exists) return { state: 'not_found' };
  const session = sessionSnap.data() as { uid: string | null; netAmountUsd: number; paymentMethod: PaymentMethod; status: string };
  if (session.uid && session.uid !== uid) return { state: 'not_found' };
  if (session.status === 'paid') return { state: 'escrow' };

  const invoices = await loadSessionInvoices(sessionId, uid);
  const total = invoices.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  // Bundles write one invoice per item; settle only once the whole quote is present.
  if (Math.abs(total - session.netAmountUsd) > invoices.length + 1) {
    return { state: total < session.netAmountUsd ? 'incomplete' : 'review', message: 'Invoice total does not match the payment quote' };
  }
  for (const inv of invoices) {
    const floor = await priceFloorFor(inv);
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
  if (!ONLINE_METHODS.includes(session.paymentMethod)) return { state: 'awaiting_transfer' };
  if (stripeKey()) return { state: 'awaiting_payment' };
  if (simulatedPaymentsAllowed()) {
    await moveToEscrow(invoices, sessionId, 'simulated_gateway');
    return { state: 'escrow' };
  }
  return { state: 'awaiting_payment', message: 'Online payments are not configured' };
}

function verifyStripeSignature(raw: Buffer, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${raw.toString('utf8')}`).digest('hex');
  return expected.length === parts.v1.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1));
}

/** Releases unpaid online holds so abandoned checkouts don't block inventory. */
async function sweepExpiredHolds(): Promise<void> {
  if (!adminDb) return;
  const db = adminDb;
  const cutoff = new Date(Date.now() - HOLD_MINUTES * 60_000);
  const stale = await db.collection('bookings').where('status', '==', 'pending').where('createdAt', '<', cutoff).limit(50).get();
  for (const doc of stale.docs) {
    const b = doc.data() as { paymentMethod?: string };
    if (!b.paymentMethod || !ONLINE_METHODS.includes(b.paymentMethod as PaymentMethod)) continue;
    const invSnap = await db.collection('invoices').where('referenceId', '==', doc.id).limit(1).get();
    if (invSnap.docs.some((d) => d.data().status !== 'unpaid')) continue;
    const locks = await db.collection('inventoryLocks').where('bookingId', '==', doc.id).limit(400).get();
    const batch = db.batch();
    batch.update(doc.ref, { status: 'cancelled', cancellationReason: 'Payment not completed in time', updatedAt: FieldValue.serverTimestamp() });
    invSnap.docs.forEach((d) => batch.update(d.ref, { status: 'refunded', refundedAtText: new Date().toISOString().slice(0, 10), updatedAt: FieldValue.serverTimestamp() }));
    locks.docs.forEach((l) => batch.delete(l.ref));
    await batch.commit();
  }
}

export function registerStripeWebhook(app: Express): void {
  // Must be registered before express.json(): Stripe signs the raw body.
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), async (req: Request, res: Response) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!adminDb || !secret) return res.status(503).send('Webhook not configured');
    if (!verifyStripeSignature(req.body as Buffer, String(req.headers['stripe-signature'] || ''), secret)) {
      return res.status(400).send('Invalid signature');
    }
    const event = JSON.parse((req.body as Buffer).toString('utf8')) as {
      type: string;
      data: { object: { metadata?: { sessionId?: string; uid?: string }; payment_status?: string } };
    };
    if (event.type === 'checkout.session.completed' && event.data.object.payment_status === 'paid') {
      const { sessionId, uid } = event.data.object.metadata || {};
      if (sessionId && uid) {
        const invoices = await loadSessionInvoices(sessionId, uid);
        await moveToEscrow(invoices, sessionId, 'stripe');
      }
    }
    return res.json({ received: true });
  });
}

export function registerLedgerRoutes(app: Express): void {
  app.get('/api/ledger/status', (_req, res) => {
    res.json({
      serverEnforced: ledgerActive(),
      onlinePayments: stripeKey() ? 'stripe' : simulatedPaymentsAllowed() ? 'simulated' : 'disabled',
      reason: ledgerActive() ? undefined : initError,
    });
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
      console.error('settle failed', err);
      return res.status(500).json({ error: 'Settlement failed' });
    }
  });

  /** Creates a Stripe Checkout from the invoices stored in Firestore, never from client amounts. */
  app.post('/api/ledger/pay', async (req, res) => {
    const key = stripeKey();
    if (!adminDb || !key) return res.status(503).json({ error: 'Online payments are not configured' });
    const user = await requireUser(req);
    if (!user) return res.status(401).json({ error: 'Sign-in required' });
    const sessionId = String(req.body?.sessionId || '');
    const invoices = (await loadSessionInvoices(sessionId, user.uid)).filter((i) => i.status === 'unpaid');
    if (invoices.length === 0) return res.status(404).json({ error: 'Nothing to pay' });
    const amountCents = Math.round(invoices.reduce((s, i) => s + Number(i.amount), 0) * 100);
    const origin = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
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
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const json = (await stripeRes.json()) as { url?: string; id?: string; error?: { message?: string } };
    if (!stripeRes.ok || !json.url) return res.status(502).json({ error: json.error?.message || 'Stripe error' });
    await adminDb.collection('paymentSessions').doc(sessionId).update({ stripeSessionId: json.id, updatedAt: FieldValue.serverTimestamp() }).catch(() => undefined);
    return res.json({ url: json.url });
  });
}

/** Writes one in-app notification; deterministic ids make retries idempotent. */
async function notify(uid: string | undefined, id: string, note: Record<string, unknown>): Promise<void> {
  if (!adminDb || !uid) return;
  await adminDb.collection('users').doc(uid).collection('notifications').doc(id).set(
    { id, read: false, createdAt: FieldValue.serverTimestamp(), ...note },
    { merge: true }
  );
}

/**
 * Tells owners about new bookings and both sides of a case about new messages.
 * Only reacts to changes after startup, so a restart never replays old events.
 */
function startNotifier(): void {
  if (!adminDb) return;
  const since = new Date();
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
    (err) => console.warn('[ledger] booking notifier stopped:', err.message)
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
        const subject = e.subjectTitle || '';
        if (prev === undefined && count <= 1) {
          notify(e.targetOwnerId, `enq_${ch.doc.id}`, {
            kind: 'enquiry_new', referenceId: ch.doc.id,
            titleRu: 'Новая заявка', titleEn: 'New request', bodyRu: subject, bodyEn: subject,
          }).catch(() => undefined);
          continue;
        }
        if (prev !== undefined && count <= prev) continue;
        const last = e.messages?.[count - 1] as { senderRole?: string; text?: string; sentAtText?: string } | undefined;
        // A case first seen after startup: only a message sent today is news, not a status edit.
        if (prev === undefined && last?.sentAtText !== new Date().toISOString().slice(0, 10)) continue;
        const recipient = last?.senderRole === 'client' ? e.targetOwnerId : e.userId;
        notify(recipient, `msg_${ch.doc.id}_${count}`, {
          kind: 'enquiry_message', referenceId: ch.doc.id,
          titleRu: `Новое сообщение: ${subject}`, titleEn: `New message: ${subject}`,
          bodyRu: (last?.text || '').slice(0, 140), bodyEn: (last?.text || '').slice(0, 140),
        }).catch(() => undefined);
      }
    },
    (err) => console.warn('[ledger] enquiry notifier stopped:', err.message)
  );
}

export async function startLedger(): Promise<void> {
  if (!initLedger()) {
    console.warn(`[ledger] client mode: ${initError}. Payments are not server-enforced.`);
    return;
  }
  try {
    await adminDb!.collection('appMeta').doc('ledger').set(
      { serverEnforced: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    console.log('[ledger] server-enforced settlement is active');
  } catch (err) {
    console.error('[ledger] could not publish ledger flag:', (err as Error).message);
  }
  startNotifier();
  setInterval(() => sweepExpiredHolds().catch((e) => console.warn('[ledger] sweep failed', e.message)), 5 * 60_000);
}
