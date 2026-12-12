import { existsSync } from 'node:fs';
import express from 'express';
import path from 'path';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { initializeApp as initFirebaseApp } from 'firebase/app';
import {
  getFirestore as getFirestoreLite,
  collection as liteCollection,
  query as liteQuery,
  where as liteWhere,
  limit as liteLimit,
  getDocs as liteGetDocs,
} from 'firebase/firestore/lite';
import firebaseConfig from './firebase-applet-config.json';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getApps as getAdminApps } from 'firebase-admin/app';
import { registerSeoRoutes } from './server/seo';
import { registerPrerender } from './server/prerender';
import { readFile } from 'node:fs/promises';
import { registerAnalyticsRoutes } from './server/analytics';
import { initLedger, ledgerActive, getApprovedProjectSummary, listApprovedProjectIds, recordAnalyticsEvent, recordPaymentSession, registerLedgerRoutes, registerStripeWebhook, startLedger } from './server/ledger';
import { bankWireDetails, promptPayId, publicPaymentRails, thbPerUsd } from './server/paymentConfig';
import { clientIp, createRateLimiter, securityHeaders } from './server/security';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeaders());
const PORT = Number(process.env.PORT) || 3000;

initLedger();
registerStripeWebhook(app);
app.use(express.json({ limit: '512kb' }));
registerLedgerRoutes(app);
registerSeoRoutes(app, listApprovedProjectIds, process.env.APP_URL);
registerAnalyticsRoutes(
  app,
  recordAnalyticsEvent,
  createRateLimiter({
    windowMs: 60_000,
    max: () => 120,
    key: (req) => `evt:${clientIp(req)}`,
  })
);

async function optionalUid(req: express.Request): Promise<string | null> {
  const header = req.headers.authorization || '';
  if (!ledgerActive() || !header.startsWith('Bearer ')) return null;
  try {
    const app = getAdminApps().find((a) => a.name === 'ledger');
    return app ? (await getAdminAuth(app).verifyIdToken(header.slice(7))).uid : null;
  } catch {
    return null;
  }
}

const ALLOWED_PAYMENT_METHODS = new Set([
  'card',
  'promptpay_qr',
  'apple_pay',
  'bank_wire',
  'manager_invoice',
]);

const BUILTIN_PROMO_RATES: Record<string, number> = {
  PHUKET12: 12,
  YACHT10: 10,
  BALI10: 10,
  VIP5: 5,
  RESIDENT8: 8,
};

// Never derive the HMAC key from public values (APP_URL) or a constant baked into the repo.
// Without PAYMENT_SIGNING_SECRET a random per-process key is used: intents stay verifiable
// for this process only, and production refuses to sign at all.
const EPHEMERAL_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
function getPaymentSigningSecret(): string | null {
  const configured = process.env.PAYMENT_SIGNING_SECRET;
  if (configured && configured.length >= 32) return configured;
  // Shell mode: a production build without keys may run simulated payments, but only when asked for explicitly.
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SIMULATED_PAYMENTS !== 'true') return null;
  return EPHEMERAL_SIGNING_SECRET;
}

// Server-side promo resolution: the client may only name a code, never its percentage.
const promoDb = getFirestoreLite(
  initFirebaseApp(firebaseConfig, 'server-promo-reader'),
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
);
const promoCache = new Map<string, { pct: number; at: number }>();
const BUNDLE_TOKEN = 'BUNDLE5';
const BUNDLE_PCT = 5;
const MAX_TOTAL_DISCOUNT_PCT = 40;

async function resolveSinglePromoPct(code: string): Promise<number> {
  if (!code) return 0;
  if (BUILTIN_PROMO_RATES[code]) return BUILTIN_PROMO_RATES[code];
  const cached = promoCache.get(code);
  if (cached && Date.now() - cached.at < 60_000) return cached.pct;
  let pct = 0;
  try {
    const snap = await liteGetDocs(
      liteQuery(
        liteCollection(promoDb, 'promotions'),
        liteWhere('isActive', '==', true),
        liteWhere('promoCode', '==', code),
        liteLimit(5)
      )
    );
    const today = new Date().toISOString().slice(0, 10);
    snap.docs.forEach((d) => {
      const data = d.data() as { discountPct?: number; startDate?: string; endDate?: string };
      const inWindow =
        (!data.startDate || data.startDate <= today) && (!data.endDate || data.endDate >= today);
      if (inWindow && typeof data.discountPct === 'number') {
        pct = Math.max(pct, Math.min(80, Math.max(0, data.discountPct)));
      }
    });
  } catch (err) {
    console.warn('Promo lookup failed; treating code as invalid:', (err as Error).message);
  }
  promoCache.set(code, { pct, at: Date.now() });
  return pct;
}

/** Accepts "CODE", "BUNDLE5" or "BUNDLE5+CODE". Returns the validated total percentage. */
async function resolvePromoDiscountPct(normalized: string): Promise<number> {
  if (!normalized) return 0;
  const tokens = normalized.split('+').filter(Boolean).slice(0, 2);
  let total = 0;
  for (const token of tokens) {
    // TODO(stage-2): BUNDLE5 is still asserted by the client; move bundle pricing server-side.
    total += token === BUNDLE_TOKEN ? BUNDLE_PCT : await resolveSinglePromoPct(token);
  }
  return Math.min(MAX_TOTAL_DISCOUNT_PCT, Math.round(total));
}

function signPaymentIntentPayload(payload: {
  sessionId: string;
  netAmountUsd: number;
  paymentMethod: string;
  issuedAt: number;
}): string {
  const secret = getPaymentSigningSecret();
  if (!secret) throw new Error('PAYMENT_SIGNING_SECRET is not configured');
  const data = `${payload.sessionId}|${payload.netAmountUsd}|${payload.paymentMethod}|${payload.issuedAt}`;
  return crypto
    .createHmac('sha256', secret)
    .update(data)
    .digest('hex');
}

function computeCrc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function formatTlv(tag: string, value: string): string {
  return `${tag}${String(value.length).padStart(2, '0')}${value}`;
}

function buildThaiPromptPayPayload(thbAmount: number): string {
  const merchantTarget = promptPayId() || '';
  const merchantInfo =
    formatTlv('00', 'A000000677010111') + formatTlv('01', merchantTarget);
  const formattedAmt = Math.max(1, thbAmount).toFixed(2);
  const raw =
    formatTlv('00', '01') +
    formatTlv('01', '12') +
    formatTlv('29', merchantInfo) +
    formatTlv('53', '764') +
    formatTlv('54', formattedAmt) +
    formatTlv('58', 'TH') +
    formatTlv('59', 'ONE-STOP ABROAD') +
    formatTlv('60', 'PHUKET') +
    '6304';
  return `${raw}${computeCrc16Ccitt(raw)}`;
}

let ai: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!ai) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
      ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
  }
  return ai;
}

// Phase 2 Checkout Session & Multi-Rail Payment Intent
// Public, non-secret runtime config for the browser. The Maps key must be a
// browser key restricted by HTTP referrer in Google Cloud Console.
app.get('/api/public-config', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ mapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '', paymentRails: publicPaymentRails() });
});

// Liveness probe for the host / uptime monitor. Reveals nothing beyond "the process answers".
app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true });
});

const paymentLimiter = createRateLimiter({
  windowMs: 60_000,
  max: () => 30,
  key: (req) => `pay:${clientIp(req)}`,
  message: 'Too many payment requests. Please wait a minute.',
});
app.use('/api/payments', paymentLimiter);

app.post('/api/payments/session', async (req, res) => {
  const {
    amountUsd,
    paymentMethod,
    itemTitle,
    promoCode,
    customerEmail,
    referenceType,
  } = req.body || {};

  const grossUsd = Math.round(Number(amountUsd) || 0);
  if (!Number.isFinite(grossUsd) || grossUsd <= 0 || grossUsd > 50_000_000) {
    return res.status(400).json({ error: 'Invalid checkout amountUsd' });
  }

  const method = String(paymentMethod || 'card');
  if (!ALLOWED_PAYMENT_METHODS.has(method)) {
    return res.status(400).json({ error: 'Unsupported paymentMethod' });
  }

  if (!getPaymentSigningSecret()) {
    return res.status(503).json({ error: 'Payments are not configured on this server' });
  }
  const bankDetails = bankWireDetails();
  if (method === 'bank_wire' && !bankDetails) {
    return res.status(400).json({ error: 'Bank transfer is not available yet' });
  }
  if (method === 'promptpay_qr' && !promptPayId()) {
    return res.status(400).json({ error: 'PromptPay is not available yet' });
  }

  const normalizedPromo = String(promoCode || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_+-]/g, '')
    .slice(0, 48);

  const appliedDiscountPct = await resolvePromoDiscountPct(normalizedPromo);

  const discountUsd =
    appliedDiscountPct > 0
      ? Math.min(Math.round((grossUsd * appliedDiscountPct) / 100), Math.max(0, grossUsd - 1))
      : 0;
  const netAmountUsd = Math.max(1, grossUsd - discountUsd);
  const thbAmount = Math.round(netAmountUsd * thbPerUsd());
  const issuedAt = Date.now();
  const sessionId = `chk_${issuedAt}_${crypto.randomBytes(4).toString('hex')}`;
  const intentToken = signPaymentIntentPayload({
    sessionId,
    netAmountUsd,
    paymentMethod: method,
    issuedAt,
  });

  const uid = await optionalUid(req);
  if (ledgerActive() && !uid) {
    return res.status(401).json({ error: 'Sign-in required to start a payment' });
  }
  if (ledgerActive()) {
    await recordPaymentSession({
      sessionId,
      uid,
      grossAmountUsd: grossUsd,
      netAmountUsd,
      discountPct: appliedDiscountPct,
      promoCode: appliedDiscountPct > 0 ? normalizedPromo : undefined,
      paymentMethod: method,
      itemTitle: String(itemTitle || 'Reservation').slice(0, 120),
    });
  }

  return res.json({
    sessionId,
    issuedAt,
    intentToken,
    settlement: ledgerActive() ? 'server' : 'client',
    paymentMethod: method,
    referenceType: String(referenceType || 'booking').slice(0, 32),
    grossAmountUsd: grossUsd,
    appliedPromoCode: appliedDiscountPct > 0 ? normalizedPromo : undefined,
    appliedDiscountPct,
    discountUsd,
    netAmountUsd,
    thbAmount,
    promptPayPayload:
      method === 'promptpay_qr' ? buildThaiPromptPayPayload(thbAmount) : undefined,
    bankWireDetails:
      method === 'bank_wire' && bankDetails
        ? { ...bankDetails, referenceCode: sessionId.slice(0, 18).toUpperCase() }
        : undefined,
    expiresAt: new Date(issuedAt + 15 * 60 * 1000).toISOString(),
  });
});

// Phase 2 Payment Confirmation & Signed Receipt Generation
app.post('/api/payments/confirm', (req, res) => {
  const { sessionId, netAmountUsd, paymentMethod, issuedAt, intentToken } = req.body || {};

  const cleanSessionId = String(sessionId || '').trim();
  const amount = Math.round(Number(netAmountUsd) || 0);
  const method = String(paymentMethod || '');
  const ts = Number(issuedAt);
  const token = String(intentToken || '');

  if (
    !/^[a-zA-Z0-9_-]{6,80}$/.test(cleanSessionId) ||
    !ALLOWED_PAYMENT_METHODS.has(method) ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    !Number.isFinite(ts) ||
    !/^[a-f0-9]{64}$/.test(token)
  ) {
    return res.status(400).json({ error: 'Invalid payment confirmation parameters' });
  }

  // Reject expired intents (> 1 hour)
  if (!getPaymentSigningSecret()) {
    return res.status(503).json({ error: 'Payments are not configured on this server' });
  }
  if (Math.abs(Date.now() - ts) > 3600_000) {
    return res.status(400).json({ error: 'Payment session expired. Please refresh quote.' });
  }

  const expected = signPaymentIntentPayload({
    sessionId: cleanSessionId,
    netAmountUsd: amount,
    paymentMethod: method,
    issuedAt: ts,
  });

  const valid = crypto.timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(expected, 'hex'));
  if (!valid) {
    return res.status(403).json({ error: 'Invalid payment intent signature' });
  }

  const paymentReference = `pay_${cleanSessionId.slice(4, 18)}_${crypto.randomBytes(3).toString('hex')}`;
  const receiptNumber = `RCP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
    .randomBytes(3)
    .toString('hex')
    .toUpperCase()}`;

  return res.json({
    verified: true,
    paymentMethod: method,
    receiptNumber,
    netAmountUsd: amount,
    // With the server ledger active the receipt only proves the quote; escrow is set by /api/ledger/settle.
    paymentReference: ledgerActive() ? cleanSessionId : paymentReference,
    settlement: ledgerActive() ? 'server' : 'client',
    invoiceStatus: ledgerActive() || method === 'manager_invoice' ? 'unpaid' : 'escrow',
    confirmedAt: new Date().toISOString(),
  });
});

// Phase 2 RFC 5545 iCalendar Export Feed for Property & OTA Channel Sync
app.get('/api/ical/:propertySlug', (req, res) => {
  const rawSlug = String(req.params.propertySlug || '').replace(/\.ics$/i, '');
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(rawSlug)) {
    return res.status(400).type('text/plain').send('Invalid property ID');
  }

  const rawTitle = String(req.query.title || rawSlug)
    .replace(/[\r\n,;]/g, ' ')
    .slice(0, 100);
  const rawBlocks = String(req.query.blocks || '').slice(0, 1500);

  const events: string[] = [];
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  if (rawBlocks) {
    const items = rawBlocks.split(',').slice(0, 40);
    items.forEach((item, idx) => {
      const match = /^(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})(?::([a-zA-Z0-9 _-]{1,40}))?$/.exec(
        item.trim()
      );
      if (!match) return;
      const startCompact = match[1].replace(/-/g, '');
      const endCompact = match[2].replace(/-/g, '');
      const summary = match[3] || 'Reserved / Blocked';
      events.push(
        [
          'BEGIN:VEVENT',
          `UID:${rawSlug}-${startCompact}-${idx}@onestopabroad.local`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART;VALUE=DATE:${startCompact}`,
          `DTEND;VALUE=DATE:${endCompact}`,
          `SUMMARY:${summary} (${rawTitle})`,
          'STATUS:CONFIRMED',
          'END:VEVENT',
        ].join('\r\n')
      );
    });
  }

  const icsBody = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//One-Stop Abroad//Channel Calendar Sync//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${rawTitle}`,
    ...events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `inline; filename="${rawSlug}.ics"`);
  return res.send(icsBody);
});

// The AI routes spend paid quota. With the ledger active they need a signed-in user; anonymous
// demo traffic (no ledger) is allowed but tightly rate limited per client address.
const geminiLimiter = createRateLimiter({
  windowMs: 60 * 60_000,
  max: (req) => ((req as express.Request & { uid?: string }).uid ? 40 : 8),
  key: (req) => `ai:${(req as express.Request & { uid?: string }).uid || clientIp(req)}`,
  message: 'AI request limit reached. Please try again in an hour.',
});

app.use('/api/gemini', async (req, res, next) => {
  const uid = await optionalUid(req);
  if (ledgerActive() && !uid) return res.status(401).json({ error: 'Sign-in required' });
  (req as express.Request & { uid?: string }).uid = uid || undefined;
  next();
}, geminiLimiter);

// One voice for every AI answer: the platform's calm, friendly, competent tone.
function voiceInstruction(lang: unknown): string {
  const ru = lang === 'ru';
  return `Write in ${ru ? 'Russian' : 'English'}. Voice: calm, friendly and competent, like an experienced local advisor talking to a client. Plain words, short sentences, no hype, no exclamation marks, no capital-letter emphasis. Say what is certain, flag what must be checked with a lawyer or the immigration office, and end with one practical next step.${ru ? ' Use natural Russian, not calques from English; prefer «защищённая оплата» to «эскроу» and «квартира» or «объект» to «юнит».' : ''}`;
}

// Gemini Relocation & Local Guide Chat (with Google Search Grounding)
app.post('/api/gemini/chat', async (req, res) => {
  const { message, visaType, userContext, destinationName, lang } = req.body || {};
  const dest = destinationName || 'Phuket';

  const client = getGeminiClient();
  if (!client) {
    const mockText = `Relocation guidance for ${dest} (local advisory mode; configure GEMINI_API_KEY for live Google Search grounding):

- **Visa Pathways**:
  * **Digital Nomad / Remote Worker**: Destination Thailand Visa (DTV) offers 5-year multi-entry validity (180 days per entry) with proof of 500,000 THB savings and remote employment.
  * **Family / Long-Stay**: Non-Immigrant O or KITAS family permits require verified marriage/birth documentation and local address registration.
  * **Retiree**: Non-Immigrant O-A (Thailand, age 50+) or E33G (Indonesia, age 55+) require qualifying deposits or pension income.

- **Lease & Property Compliance**:
  * Always require TM30 / local police address registration within 24–48 hours of check-in.
  * Foreign condo freehold ownership in Thailand is capped at 49% of building saleable area; villas typically use 30-year registered leaseholds.

You can book vetted immigration attorneys and legal counsel directly in the Services tab with escrow protection.`;

    return res.json({
      text: mockText,
      groundingSources: [
        { title: 'Thailand Immigration Bureau', uri: 'https://www.immigration.go.th/' },
      ],
    });
  }

  try {
    const prompt = `You are a relocation and expat specialist on the One-Stop Abroad platform.
Destination focus: ${dest}.
Client Name: ${userContext?.name || 'Guest'}
Nationality: ${userContext?.nationality || 'Unspecified'}
Target Visa Track: ${visaType || 'General inquiry'}

Client Question: "${String(message || '').slice(0, 1000)}"

Provide accurate, practical guidance for ${dest} covering visa requirements, local address registration (TM30 / local equivalent), neighborhoods, schools, or property ownership rules. Keep the response concise (3–4 well-structured paragraphs or bullet sections) and use Google Search grounding for current regulations.

${voiceInstruction(lang)}`;

    const response = await client.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
      },
    });

    const text = response.text || 'Unable to generate response. Please try again.';
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const groundingSources = chunks
      .map((chunk: any) => (chunk.web ? { title: chunk.web.title, uri: chunk.web.uri } : null))
      .filter(Boolean);

    res.json({ text, groundingSources });
  } catch (error: any) {
    console.error('Gemini chat error:', error);
    res.status(500).json({ error: 'Failed to generate advisory response.' });
  }
});

// Gemini Property ROI & Investment Scenario Planner
app.post('/api/gemini/investment', async (req, res) => {
  const {
    propertyTitle,
    propertyArea,
    destinationName,
    purchasePrice,
    projectedYield,
    occupancyRate,
    maintenanceCost,
    customBudget,
    occupancyProjection,
    adrProjection,
    lang,
  } = req.body || {};

  if (!propertyTitle || !purchasePrice) {
    return res.status(400).json({ error: 'Missing property details' });
  }

  const dest = destinationName || 'Phuket';
  const estOccupancy = Number(occupancyProjection || occupancyRate || 80);
  const price = Number(customBudget || purchasePrice);
  const maint = Number(maintenanceCost || 3500);
  const adr = Number(adrProjection || 180);
  const grossRev = Math.round(adr * 365 * (estOccupancy / 100));
  const mgmtFee = Math.round(grossRev * 0.15);
  const netRev = Math.max(0, grossRev - mgmtFee - maint);
  const netYield = parseFloat(((netRev / price) * 100).toFixed(2));

  const client = getGeminiClient();
  if (!client) {
    const report = `### Investment Scenario Memo: ${propertyTitle}
*Location: ${propertyArea || 'Central'}, ${dest}*

#### 1. Cashflow & Yield Sensitivity
- **Acquisition Budget**: $${price.toLocaleString()} USD
- **Projected Occupancy / ADR**: ${estOccupancy}% at $${adr} USD / night
- **Projected Gross Annual Revenue**: $${grossRev.toLocaleString()} USD
- **Turnkey Management (15%) & Maintenance**: -$${(mgmtFee + maint).toLocaleString()} USD
- **Estimated Net Cash Yield**: **${netYield}%** ($${netRev.toLocaleString()} USD / yr)

#### 2. Ownership & Legal Due Diligence
- Verify building foreign freehold quota (or registered leasehold term limits and extension clauses) through vetted legal counsel prior to deposit release.
- Escrow reservation deposits protect capital pending title deed inspection.

*Note: Configure GEMINI_API_KEY for live market narrative generation. Numbers reflect modeled assumptions.*`;

    return res.json({ text: report });
  }

  try {
    const prompt = `You are an experienced real-estate financial analyst for ${dest}.
Analyze this investment scenario concisely in Markdown (max 350 words):
- Asset: "${propertyTitle}" in ${propertyArea || 'central district'}, ${dest}
- Acquisition Price: $${price.toLocaleString()} USD
- Baseline Gross Yield: ${projectedYield || 8.5}%
- Scenario Occupancy: ${estOccupancy}% | Scenario ADR: $${adr}/night
- Modeled Gross Revenue: $${grossRev.toLocaleString()} USD
- Management Fee (15%): $${mgmtFee.toLocaleString()} USD | Maintenance: $${maint.toLocaleString()} USD
- Modeled Net Revenue: $${netRev.toLocaleString()} USD (${netYield}% net yield)

Cover: (1) Cashflow assessment, (2) District demand drivers in ${propertyArea || dest}, (3) Foreign ownership / leasehold diligence steps, and (4) Turnkey management setup at 15%.

${voiceInstruction(lang)}`;

    const response = await client.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({ text: response.text || 'Unable to compile investment report.' });
  } catch (error: any) {
    console.error('Gemini investment error:', error);
    res.status(500).json({ error: 'Failed to generate investment scenario.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    let template: string | undefined;
    registerPrerender(
      app,
      async () => (template ??= await readFile(path.join(distPath, 'index.html'), 'utf8')),
      getApprovedProjectSummary,
      process.env.APP_URL
    );
    app.get(/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/, (req, res, next) => {
      res.vary('Accept-Encoding');
      const compressed = path.join(distPath, req.path + '.gz');
      if (!req.acceptsEncodings('gzip') || !existsSync(compressed)) return next();
      res.type(req.path.endsWith('.js') ? 'application/javascript' : 'text/css');
      res.setHeader('Content-Encoding', 'gzip');
      res.sendFile(compressed, { immutable: true, maxAge: '1y' });
    });
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  await startLedger();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running at http://localhost:${PORT}`);
  });
}

startServer();
