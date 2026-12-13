import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  isLedgerAdmin,
  ledgerDb,
  requireUser,
} from './ledger';
import { isDemoDocument } from '../src/data/seedPaths';
import { touchPattern } from '../src/domain/attribution';
import { createRateLimiter, clientIp } from './security';
const sources = [
  'bookings',
  'serviceTickets',
  'directOrders',
  'deals',
  'enquiries',
  'investmentInquiries',
];
const id = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(v);
const check = (v: unknown) => {
  if (!v) throw Error('invalid');
};
export async function journeyRows(db: Firestore, destination: string) {
  check(id(destination));
  const root = db.doc('businessOperations/' + destination);
  return db.runTransaction(
    async (tx) => {
      const [terms, tasks, ...lists] = await Promise.all(
        [
          root.collection('channels'),
          root
            .collection('tasks')
            .select('source', 'sourceId', 'status', 'assignedTo'),
          ...sources.map((s) =>
            db
              .collection(s)
              .where('destinationId', '==', destination)
              .select(
                'touch',
                'userId',
                'buyerId',
                'ownerId',
                'stayOwnerId',
                'providerOwnerId',
                'supplierId',
                'status',
                'stage',
                'directOrderId',
                'inquiryId',
                'createdAt',
                'clientName',
                'subjectTitle',
                'title',
                'propertyTitle',
                'projectTitle',
                'providerName',
                'stayTitle',
              ),
          ),
        ].map((q) => tx.get(q.limit(5001))),
      );
      if ([terms, tasks, ...lists].some((x) => x.size > 5000))
        throw Error('limit');
      const links = new Map(terms.docs.map((d) => [d.id, d.data()]));
      const jobs = new Map<string, string[]>();
      for (const d of tasks.docs) {
        const t = d.data(),
          key = t.source + '_' + t.sourceId;
        jobs.set(key, [
          ...(jobs.get(key) || []),
          t.assignedTo + ' · ' + t.status,
        ]);
      }
      return lists
        .flatMap((list, i) =>
          list.docs.flatMap((d) => {
            const source = sources[i],
              r = d.data(),
              key = source + '_' + d.id;
            if (isDemoDocument(source, d.id) || r.directOrderId) return [];
            const t = links.get(key);
            const date =
              typeof r.createdAt === 'string'
                ? r.createdAt
                : r.createdAt?.toDate?.().toISOString() || '';
            return [
              {
                key,
                source,
                id: d.id,
                client: r.userId || r.buyerId || '',
                name: r.clientName || '',
                title:
                  r.subjectTitle ||
                  r.stayTitle ||
                  r.providerName ||
                  r.title ||
                  r.projectTitle ||
                  r.propertyTitle ||
                  '',
                supplier:
                  r.stayOwnerId ||
                  r.providerOwnerId ||
                  r.supplierId ||
                  r.ownerId ||
                  '',
                stage: r.stage || r.status || '',
                date,
                jobs: jobs.get(key) || [],
                touch:
                  typeof r.touch === 'string' && touchPattern.test(r.touch)
                    ? r.touch
                    : '',
                lead:
                  t?.lead ??
                  (source === 'deals' && r.inquiryId
                    ? 'investmentInquiries_' + r.inquiryId
                    : ''),
                kind: t?.kind || '',
                partner: t?.partner || '',
                basis: t?.basis || 'none',
                amount: t?.amount || 0,
                days: t?.days || 0,
                revision: t?.revision || 0,
              },
            ];
          }),
        )
        .sort((a, b) => b.date.localeCompare(a.date));
    },
    { readOnly: true },
  );
}
export type Journey = Awaited<ReturnType<typeof journeyRows>>[number];
export async function recordChannel(
  db: Firestore,
  uid: string,
  b: Record<string, any>,
) {
  const {
    source,
    destination,
    kind,
    partner,
    basis,
    amount,
    days,
    revision,
    lead,
  } = b;
  check(
    id(destination) &&
      sources.includes(source) &&
      id(b.id) &&
      !isDemoDocument(source, b.id),
  );
  check(
    ['direct', 'agent', 'operator', 'other'].includes(kind) &&
      (kind === 'direct' ? partner === '' && basis === 'none' : id(partner)),
  );
  check(
    ['none', 'fee', 'gross', 'flat'].includes(basis) &&
      Number.isSafeInteger(amount) &&
      amount >= 0 &&
      amount <= (basis === 'flat' ? 100000000 : 10000) &&
      (basis === 'none' ? amount === 0 : amount > 0) &&
      Number.isInteger(days) &&
      days >= 0 &&
      days <= 365,
  );
  const key = source + '_' + b.id;
  const ref = db.doc('businessOperations/' + destination + '/channels/' + key);
  return db.runTransaction(async (tx) => {
    const [row, prior] = await tx.getAll(db.doc(source + '/' + b.id), ref);
    const r = row.data();
    check(r && r.destinationId === destination && !r.directOrderId);
    if ((prior.data()?.revision ?? 0) !== revision) throw Error('stale');
    if (lead !== '') {
      check(typeof lead === 'string' && sources.indexOf(source) < 4);
      const [collection, ...parts] = lead.split('_'),
        lid = parts.join('_');
      check(
        sources.slice(4).includes(collection) &&
          id(lid) &&
          !isDemoDocument(collection, lid),
      );
      const e = (await tx.get(db.doc(collection + '/' + lid))).data();
      check(
        e &&
          e.destinationId === destination &&
          e.userId &&
          e.userId === (r!.userId || r!.buyerId),
      );
    }
    if (source === 'deals' && r!.inquiryId)
      check(lead === 'investmentInquiries_' + r!.inquiryId);
    const change = {
      kind,
      partner,
      basis,
      amount,
      days,
      lead,
      revision: revision + 1,
      by: uid,
      at: FieldValue.serverTimestamp(),
    };
    tx.set(ref, change);
    tx.create(ref.collection('history').doc(String(revision + 1)), change);
  });
}
export function registerJourney(app: Express) {
  app.post(
    '/api/owner/journey',
    createRateLimiter({ windowMs: 60000, max: () => 35, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'no-store, private');
      try {
        const db = ledgerDb();
        if (!db) return res.sendStatus(503);
        const u = await requireUser(req);
        if (
          !u ||
          u.email !== BOOTSTRAPPED_ADMIN_EMAIL ||
          !(await isLedgerAdmin(u))
        )
          return res.sendStatus(403);
        if (req.body?.action === 'save') {
          await recordChannel(db, u.uid, req.body);
          return res.json({ ok: true });
        }
        if (req.body?.action !== 'list') return res.sendStatus(400);
        const rows = await journeyRows(db, req.body.destination);
        if (!(await isLedgerAdmin(u))) return res.sendStatus(403);
        return res.json(rows);
      } catch (e) {
        const m = (e as Error).message;
        return res.sendStatus(
          m === 'invalid' ? 400 : m === 'stale' ? 409 : 503,
        );
      }
    },
  );
}
