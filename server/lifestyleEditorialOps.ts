import type { Express, Request } from 'express';
import crypto from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { ledgerDb, requireUser } from './ledger';
import { lifestyleRole, saveLifestyleArticle } from './lifestyleCms';
import { idPattern, only } from './lifestyleContent';
import { eventCategories } from '../src/domain/lifestyle';

const destinations = new Set(['phuket', 'bali']);
const eventCategorySet = new Set<string>(eventCategories);
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const isoOrDayPattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/;
const freqSet = new Set(['daily', 'weekly', 'monthly']);
const sourceStatusSet = new Set(['active', 'paused']);
const submissionStatusSet = new Set(['new', 'in_review', 'converted', 'rejected']);

const fail = (status: number, message: string): never => {
  throw Object.assign(new Error(message), { status });
};

const root = (destination: string) => 'lifestyleBooks/' + destination;
const millis = (v: unknown) =>
  typeof (v as { toMillis?: () => number })?.toMillis === 'function'
    ? (v as { toMillis: () => number }).toMillis()
    : typeof v === 'number'
      ? v
      : null;

function plainText(value: unknown, max: number, multiline = false): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  if (/[<>]/.test(trimmed)) return null;
  if (multiline ? /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(trimmed) : /[\x00-\x1F\x7F]/.test(trimmed)) return null;
  return trimmed;
}

function optionalPlainText(value: unknown, max: number, multiline = false): string | undefined | null {
  if (value === undefined || value === null || value === '') return undefined;
  return plainText(value, max, multiline);
}

function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface ValidatedSource {
  name: string;
  url: string;
  category: string;
  checkFrequency: 'daily' | 'weekly' | 'monthly';
  status: 'active' | 'paused';
  lastCheckedAt?: string;
  notes?: string;
}

export function validateEditorialSource(input: unknown): ValidatedSource | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  if (!only(raw, ['name', 'url', 'category', 'checkFrequency', 'status', 'lastCheckedAt', 'notes'])) return null;
  const name = plainText(raw.name, 160);
  const url = safeHttpsUrl(raw.url);
  const category = plainText(raw.category, 60);
  const checkFrequency = typeof raw.checkFrequency === 'string' && freqSet.has(raw.checkFrequency)
    ? (raw.checkFrequency as ValidatedSource['checkFrequency'])
    : null;
  const status = typeof raw.status === 'string' && sourceStatusSet.has(raw.status)
    ? (raw.status as ValidatedSource['status'])
    : null;
  if (!name || !url || !category || !checkFrequency || !status) return null;
  const lastCheckedAt = raw.lastCheckedAt === undefined || raw.lastCheckedAt === ''
    ? undefined
    : typeof raw.lastCheckedAt === 'string' && dayPattern.test(raw.lastCheckedAt)
      ? raw.lastCheckedAt
      : null;
  if (lastCheckedAt === null) return null;
  const notes = optionalPlainText(raw.notes, 1000, true);
  if (notes === null) return null;
  return {
    name,
    url,
    category,
    checkFrequency,
    status,
    ...(lastCheckedAt ? { lastCheckedAt } : {}),
    ...(notes ? { notes } : {}),
  };
}

export interface ValidatedEventSubmission {
  locale?: 'ru' | 'en';
  title: string;
  sourceUrl: string;
  startsAt: string;
  endsAt?: string;
  organizer?: string;
  venue?: string;
  area?: string;
  category?: string;
  cost?: string;
  isFree?: boolean;
  registrationRequired?: boolean;
  summary?: string;
  contact?: string;
}

export function validateEventSubmission(input: unknown): ValidatedEventSubmission | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;
  if (
    !only(raw, [
      'locale',
      'title',
      'sourceUrl',
      'startsAt',
      'endsAt',
      'organizer',
      'venue',
      'area',
      'category',
      'cost',
      'isFree',
      'registrationRequired',
      'summary',
      'contact',
    ])
  ) {
    return null;
  }
  const locale =
    raw.locale === undefined || raw.locale === ''
      ? undefined
      : raw.locale === 'ru' || raw.locale === 'en'
        ? raw.locale
        : null;
  if (locale === null) return null;
  const title = plainText(raw.title, 160);
  const sourceUrl = safeHttpsUrl(raw.sourceUrl);
  const startsAt =
    typeof raw.startsAt === 'string' && isoOrDayPattern.test(raw.startsAt.trim()) && Number.isFinite(Date.parse(raw.startsAt.trim()))
      ? raw.startsAt.trim()
      : null;
  if (!title || !sourceUrl || !startsAt) return null;
  const endsAt =
    raw.endsAt === undefined || raw.endsAt === ''
      ? undefined
      : typeof raw.endsAt === 'string' && isoOrDayPattern.test(raw.endsAt.trim()) && Number.isFinite(Date.parse(raw.endsAt.trim()))
        ? raw.endsAt.trim()
        : null;
  if (endsAt === null) return null;
  if (endsAt && Date.parse(endsAt) < Date.parse(startsAt)) return null;

  const organizer = optionalPlainText(raw.organizer, 160);
  const venue = optionalPlainText(raw.venue, 200);
  const area = optionalPlainText(raw.area, 120);
  const cost = optionalPlainText(raw.cost, 200);
  const summary = optionalPlainText(raw.summary, 1500, true);
  const contact = optionalPlainText(raw.contact, 200);
  if ([organizer, venue, area, cost, summary, contact].some((v) => v === null)) return null;

  const category =
    raw.category === undefined || raw.category === ''
      ? undefined
      : typeof raw.category === 'string' && eventCategorySet.has(raw.category)
        ? raw.category
        : null;
  if (category === null) return null;

  const isFree = raw.isFree === undefined ? undefined : typeof raw.isFree === 'boolean' ? raw.isFree : null;
  if (isFree === null) return null;
  const registrationRequired =
    raw.registrationRequired === undefined
      ? undefined
      : typeof raw.registrationRequired === 'boolean'
        ? raw.registrationRequired
        : null;
  if (registrationRequired === null) return null;

  return {
    ...(locale ? { locale } : {}),
    title,
    sourceUrl,
    startsAt,
    ...(endsAt ? { endsAt } : {}),
    ...(organizer ? { organizer } : {}),
    ...(venue ? { venue } : {}),
    ...(area ? { area } : {}),
    ...(category ? { category } : {}),
    ...(cost ? { cost } : {}),
    ...(isFree !== undefined ? { isFree } : {}),
    ...(registrationRequired !== undefined ? { registrationRequired } : {}),
    ...(summary ? { summary } : {}),
    ...(contact ? { contact } : {}),
  };
}

// Per-IP sliding-window limiter for public organizer event submissions (10 / 15 min).
const SUBMISSION_WINDOW_MS = 15 * 60_000;
const SUBMISSION_MAX_PER_WINDOW = 10;
const submissionHits = new Map<string, number[]>();

function checkSubmissionRate(ip: string): boolean {
  const now = Date.now();
  const prev = submissionHits.get(ip) || [];
  const recent = prev.filter((ts) => now - ts < SUBMISSION_WINDOW_MS);
  if (recent.length >= SUBMISSION_MAX_PER_WINDOW) {
    submissionHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  submissionHits.set(ip, recent);
  if (submissionHits.size > 2000) {
    for (const [key, list] of submissionHits.entries()) {
      if (!list.some((ts) => now - ts < SUBMISSION_WINDOW_MS)) submissionHits.delete(key);
    }
  }
  return true;
}

function editorialGateOpen(): boolean {
  return Boolean(process.env.FIRESTORE_EMULATOR_HOST) || process.env.LIFESTYLE_CMS_ENABLED === 'true';
}

type Actor = { uid: string; email?: string };

export function registerLifestyleEditorialOps(app: Express) {
  const handle =
    (fn: (req: Request, db: Firestore, actor: Actor | null) => Promise<unknown>, authenticated = true) =>
    async (req: any, res: any) => {
      res.set('Cache-Control', 'no-store');
      try {
        const destination = String(req.params.destination || '');
        if (!destinations.has(destination)) return res.sendStatus(404);
        const db = ledgerDb();
        if (!db) return res.status(503).json({ error: 'Editorial database unavailable' });
        const actor = authenticated ? await requireUser(req) : null;
        if (authenticated && !actor) return res.sendStatus(401);
        if (authenticated && !(await lifestyleRole(db, actor!, destination))) return res.sendStatus(403);
        res.json(await fn(req, db, actor));
      } catch (e: any) {
        res.status(e.status || 500).json({ error: e.status ? e.message : 'Editorial operation failed' });
      }
    };

  const base = '/api/editorial/lifestyle/:destination';

  // --- Official Sources Registry ---
  app.get(
    base + '/sources',
    handle(async (req, db) => {
      const destination = String(req.params.destination);
      const snap = await db.collection(root(destination) + '/sources').orderBy('updatedAt', 'desc').limit(200).get();
      return {
        sources: snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: data.name,
            url: data.url,
            category: data.category,
            checkFrequency: data.checkFrequency,
            status: data.status,
            lastCheckedAt: data.lastCheckedAt || '',
            notes: data.notes || '',
            updatedAt: millis(data.updatedAt),
          };
        }),
      };
    }),
  );

  app.put(
    base + '/sources/:id',
    handle(async (req, db, actor) => {
      const destination = String(req.params.destination);
      const id = String(req.params.id);
      if (!idPattern.test(id)) fail(400, 'Invalid source id');
      if (!editorialGateOpen()) fail(503, 'Editorial publication gate is closed');
      const role = await lifestyleRole(db, actor!, destination);
      if (role !== 'publisher' && role !== 'admin') fail(403, 'Publisher required');
      const validated = validateEditorialSource(req.body);
      if (!validated) fail(400, 'Invalid source payload');
      const ref = db.doc(root(destination) + '/sources/' + id);
      await ref.set(
        {
          ...validated,
          destination,
          updatedBy: actor!.uid,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
      const saved = await ref.get();
      const data = saved.data()!;
      return {
        source: {
          id: saved.id,
          name: data.name,
          url: data.url,
          category: data.category,
          checkFrequency: data.checkFrequency,
          status: data.status,
          lastCheckedAt: data.lastCheckedAt || '',
          notes: data.notes || '',
          updatedAt: millis(data.updatedAt),
        },
      };
    }),
  );

  app.delete(
    base + '/sources/:id',
    handle(async (req, db, actor) => {
      const destination = String(req.params.destination);
      const id = String(req.params.id);
      if (!idPattern.test(id)) fail(400, 'Invalid source id');
      if (!editorialGateOpen()) fail(503, 'Editorial publication gate is closed');
      const role = await lifestyleRole(db, actor!, destination);
      if (role !== 'publisher' && role !== 'admin') fail(403, 'Publisher required');
      await db.doc(root(destination) + '/sources/' + id).delete();
      return { ok: true, id };
    }),
  );

  // --- Organizer Event Submissions Intake Queue ---
  // Public intake: strictly validates inputs, rate-limits by IP, and stores as 'new' for editorial review.
  // NEVER publishes directly to the public events feed.
  app.post(
    '/api/lifestyle/:destination/event-submissions',
    handle(async (req, db) => {
      const destination = String(req.params.destination);
      const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
      if (!checkSubmissionRate(ip)) fail(429, 'Too many event submissions; please try again later');
      const validated = validateEventSubmission(req.body);
      if (!validated) fail(400, 'Invalid event submission; check title, HTTPS source URL and dates');
      const id = crypto.randomUUID();
      await db.doc(root(destination) + '/submissions/' + id).set({
        ...validated,
        destination,
        status: 'new',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ok: true, id, status: 'new' };
    }, false),
  );

  app.get(
    base + '/submissions',
    handle(async (req, db) => {
      const destination = String(req.params.destination);
      const snap = await db.collection(root(destination) + '/submissions').orderBy('createdAt', 'desc').limit(200).get();
      return {
        submissions: snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: data.title,
            sourceUrl: data.sourceUrl,
            startsAt: data.startsAt,
            endsAt: data.endsAt || '',
            organizer: data.organizer || '',
            venue: data.venue || '',
            area: data.area || '',
            category: data.category || '',
            cost: data.cost || '',
            isFree: Boolean(data.isFree),
            registrationRequired: Boolean(data.registrationRequired),
            summary: data.summary || '',
            contact: data.contact || '',
            status: data.status || 'new',
            draftArticleId: data.draftArticleId || '',
            reviewNote: data.reviewNote || '',
            createdAt: millis(data.createdAt),
            updatedAt: millis(data.updatedAt),
          };
        }),
      };
    }),
  );

  app.patch(
    base + '/submissions/:id',
    handle(async (req, db, actor) => {
      const destination = String(req.params.destination);
      const id = String(req.params.id);
      if (!idPattern.test(id)) fail(400, 'Invalid submission id');
      if (!editorialGateOpen()) fail(503, 'Editorial publication gate is closed');
      const role = await lifestyleRole(db, actor!, destination);
      if (!role) fail(403, 'Editorial access required');
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body) || !only(body, ['status', 'draftArticleId', 'reviewNote'])) {
        fail(400, 'Invalid submission update');
      }
      if (typeof body.status !== 'string' || !submissionStatusSet.has(body.status)) {
        fail(400, 'Invalid submission status');
      }
      if (body.status === 'rejected' && role === 'author') {
        fail(403, 'Publisher required to reject submissions');
      }
      const draftArticleId =
        body.draftArticleId === undefined || body.draftArticleId === ''
          ? undefined
          : typeof body.draftArticleId === 'string' && idPattern.test(body.draftArticleId)
            ? body.draftArticleId
            : null;
      if (draftArticleId === null) fail(400, 'Invalid draftArticleId');
      const reviewNote = optionalPlainText(body.reviewNote, 1000, true);
      if (reviewNote === null) fail(400, 'Invalid reviewNote');

      const ref = db.doc(root(destination) + '/submissions/' + id);
      const snap = await ref.get();
      if (!snap.exists) fail(404, 'Submission not found');
      await ref.update({
        status: body.status,
        ...(draftArticleId ? { draftArticleId } : {}),
        ...(reviewNote !== undefined ? { reviewNote } : {}),
        reviewedBy: actor!.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { ok: true, id, status: body.status };
    }),
  );

  // --- Batch Publish Verified Review Stories ---
  // Strictly delegates to saveLifestyleArticle(..., 'publish') ONLY for items currently in 'review'.
  // Drafts, unverified stories, or stories with missing fields/sources/rights are rejected individually.
  app.post(
    base + '/batch-publish',
    handle(async (req, db, actor) => {
      const destination = String(req.params.destination);
      if (!editorialGateOpen()) fail(503, 'Editorial publication gate is closed');
      const role = await lifestyleRole(db, actor!, destination);
      if (role !== 'publisher' && role !== 'admin') fail(403, 'Publisher required');
      const body = req.body;
      if (!body || typeof body !== 'object' || Array.isArray(body) || !only(body, ['items']) || !Array.isArray(body.items)) {
        fail(400, 'Invalid batch payload');
      }
      if (!body.items.length || body.items.length > 25) {
        fail(400, 'Batch must contain between 1 and 25 items');
      }
      const results: Array<{ id: string; ok: boolean; reason?: string }> = [];
      for (const rawItem of body.items) {
        const id = typeof rawItem?.id === 'string' ? rawItem.id : '';
        const expectedRevision = rawItem?.expectedRevision;
        if (!idPattern.test(id) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
          results.push({ id: id || 'invalid', ok: false, reason: 'Invalid id or revision' });
          continue;
        }
        try {
          const snap = await db.doc(root(destination) + '/drafts/' + id).get();
          if (!snap.exists) {
            results.push({ id, ok: false, reason: 'Story not found' });
            continue;
          }
          const data = snap.data()!;
          if (data.status !== 'review') {
            results.push({ id, ok: false, reason: 'Only verified items in review can be batch published' });
            continue;
          }
          await saveLifestyleArticle(db, actor!, destination, id, {
            expectedRevision,
            action: 'publish',
            content: data.content,
          });
          results.push({ id, ok: true });
        } catch (err: any) {
          results.push({
            id,
            ok: false,
            reason: err?.status ? String(err.message) : 'Publish failed',
          });
        }
      }
      return {
        results,
        publishedCount: results.filter((r) => r.ok).length,
      };
    }),
  );
}
