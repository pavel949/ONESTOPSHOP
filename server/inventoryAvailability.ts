import type { Express } from 'express';
import { FieldPath, type Firestore, type QuerySnapshot } from 'firebase-admin/firestore';
import { clientIp, createRateLimiter } from './security';

const resourceId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(v);
const isoDay = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const ms = Date.parse(v);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === v;
};
const sameLock = (id: string, resource: unknown, slot: unknown) =>
  resourceId(resource) && isoDay(slot) && id === resource + '__' + slot;

function publicRows(snap: QuerySnapshot) {
  return snap.docs.map(doc => {
    const { resourceId: resource, slot, supplierBlock, source } = doc.data();
    if (!sameLock(doc.id, resource, slot)) throw new Error('Invalid lock identity');
    // Explicit allowlist: never expose the booking, customer, timestamps, or other lock data.
    return { resourceId: resource as string, slot: slot as string,
      ...(supplierBlock === true ? { supplierBlock: true,
        ...(['serviceProviders', 'catalogOfferings', 'charters'].includes(source) ? { source } : {}) } : {}) };
  });
}

export function registerInventoryAvailability(app: Express, db: () => Firestore | null) {
  const limiter = createRateLimiter({
    windowMs: 60_000, max: () => 300,
    key: req => 'inventory-read:' + clientIp(req),
    message: 'Availability is busy. Please retry.',
  });
  app.post('/api/inventory/availability', limiter, async (req, res) => {
    const input = req.body;
    if (!input || typeof input !== 'object') return res.sendStatus(400);
    const { kind, date, resource, from, through, after, windows } = input;
    const store = db();
    if (!store) return res.sendStatus(503);
    res.set('Cache-Control', 'no-store');
    const locks = store.collection('inventoryLocks');
    const fields = ['resourceId', 'slot', 'supplierBlock', 'source'];
    try {
      if (kind === 'date') {
        if (!isoDay(date)) return res.sendStatus(400);
        const out = await locks.where('slot', '==', date).limit(3001).select(...fields).get();
        if (out.size > 3000) return res.sendStatus(503);
        return res.json({ rows: publicRows(out) });
      }
      if (kind === 'range') {
        if (!resourceId(resource) || !isoDay(from) || !isoDay(through) || through < from ||
          (after !== undefined && (!isoDay(after) || after < from || after > through))) return res.sendStatus(400);
        const prefix = resource + '__';
        const ordered = locks.orderBy(FieldPath.documentId());
        const page = await (after ? ordered.startAfter(prefix + after) : ordered.startAt(prefix + from))
          .endAt(prefix + through).limit(800).select(...fields).get();
        const last = page.docs.at(-1);
        const cursor = last?.id.slice(prefix.length);
        if (page.size === 800 && !isoDay(cursor)) return res.sendStatus(503);
        return res.json({ rows: publicRows(page), ...(page.size === 800 ? { next: cursor } : {}) });
      }
      if (kind === 'windows') {
        if (!Array.isArray(windows) || windows.length < 1 || windows.length > 20 ||
          windows.some(w => !resourceId(w?.resource) || !isoDay(w?.from) || !isoDay(w?.until) || w.from >= w.until)) {
          return res.sendStatus(400);
        }
        const pages = await Promise.all(windows.map(({ resource, from, until }) => {
          const prefix = resource + '__';
          return locks.orderBy(FieldPath.documentId()).startAt(prefix + from).endBefore(prefix + until)
            .limit(1).select(...fields).get();
        }));
        return res.json({ rows: pages.flatMap(publicRows) });
      }
      return res.sendStatus(400);
    } catch {
      return res.sendStatus(503);
    }
  });
}
