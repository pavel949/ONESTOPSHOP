import type { Express } from 'express';
import { getApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { FieldValue } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { isLedgerAdmin, ledgerDb, requireUser } from './ledger';
import { clientIp, createRateLimiter } from './security';

// Avoid two local reviewers contending for the same profile and document query.
// Firestore transactions and version checks remain authoritative across instances.
const pendingReviews = new Map<string, Promise<void>>();
async function inProfileOrder<T>(uid: string, action: () => Promise<T>) {
  const previous = pendingReviews.get(uid);
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  pendingReviews.set(uid, current);
  try {
    await previous;
    return await action();
  } finally {
    release();
    if (pendingReviews.get(uid) === current) pendingReviews.delete(uid);
  }
}

const validId = (s: unknown): s is string =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(s);
export async function decideKyc(
  actor: { uid: string; email?: string },
  input: unknown,
) {
  const db = ledgerDb();
  if (!db) return 503;
  const { uid, id, version, method, attested, notes } = (input || {}) as Record<
    string,
    unknown
  >;
  if (
    !validId(uid) ||
    !validId(id) ||
    typeof version !== 'string' ||
    !/^\d{1,12}:\d{1,9}$/.test(version)
  )
    return 400;
  if (uid === actor.uid) return 403;
  if (method === 'reject') {
    if (typeof notes !== 'string' || !notes.trim() || notes.length > 500)
      return 400;
  } else if (
    (method !== 'original' && method !== 'attachment') ||
    attested !== true
  )
    return 400;
  const user = db.doc('users/' + uid),
    profile = user.collection('private').doc('profile');
  const documents = user.collection('kycDocuments'),
    target = documents.doc(id);
  const audit = db.collection('kycReviews').doc();
  return inProfileOrder(uid, () => db.runTransaction(async (tx) => {
    if (!(await isLedgerAdmin(actor, tx))) return 403;
    const [parent, privateProfile] = await tx.getAll(user, profile);
    const all = await tx.get(documents);
    const current = all.docs.find((x) => x.id === id);
    if (
      !parent.exists ||
      !privateProfile.exists ||
      parent.get('uid') !== uid ||
      privateProfile.get('userId') !== uid ||
      !current ||
      current.get('userId') !== uid ||
      current.get('id') !== id ||
      current.get('status') !== 'uploaded'
    )
      return 409;
    const stamp = current.get('updatedAt');
    if (!stamp || stamp.seconds + ':' + stamp.nanoseconds !== version)
      return 409;

    let generation = '';
    if (method === 'attachment') {
      const path = current.get('storagePath');
      if (
        typeof path !== 'string' ||
        !path.startsWith('users/' + uid + '/kyc/') ||
        path.split('/').length !== 5
      )
        return 409;
      // Never use a client-supplied URL as an HTTP target or contact live storage from an isolated test.
      if (
        process.env.FIRESTORE_EMULATOR_HOST &&
        !process.env.STORAGE_EMULATOR_HOST &&
        !process.env.FIREBASE_STORAGE_EMULATOR_HOST
      )
        return 503;
      const bucket = getStorage(getApp('ledger')).bucket(
        firebaseConfig.storageBucket,
      );
      const link = new URL(String(current.get('downloadUrl')));
      if (
        link.origin !== 'https://firebasestorage.googleapis.com' ||
        link.pathname !==
          '/v0/b/' + bucket.name + '/o/' + encodeURIComponent(path)
      )
        return 409;
      const [meta] = await bucket.file(path).getMetadata();
      if (
        !meta.generation ||
        !Number(meta.size) ||
        Number(meta.size) > 15 * 1024 * 1024 ||
        meta.contentType !== current.get('contentType') ||
        !/^(application\/pdf|image\/(jpeg|png|webp|heic))$/.test(
          meta.contentType || '',
        )
      )
        return 409;
      generation = String(meta.generation);
    }
    const status = method === 'reject' ? 'missing' : 'verified';
    const states = all.docs.map((x) =>
      x.id === id ? status : x.get('status'),
    );
    const kycStatus = states.includes('uploaded')
      ? 'pending'
      : states.includes('verified')
        ? 'verified'
        : 'unverified';
    const updatedAt = FieldValue.serverTimestamp();
    tx.create(audit, {
      uid,
      docId: id,
      reviewedBy: actor.uid,
      version,
      method,
      status,
      at: updatedAt,
      generation,
    });
    tx.update(target, {
      status,
      notes: method === 'reject' ? String(notes).trim() : '',
      updatedAt,
    });
    tx.update(user, { kycStatus, updatedAt });
    tx.update(profile, { kycStatus, updatedAt });
    return 200;
  }));
}

export function registerKyc(app: Express) {
  app.post(
    '/api/admin/kyc',
    createRateLimiter({ windowMs: 60000, max: () => 40, key: clientIp }),
    async (req, res) => {
      res.set('Cache-Control', 'private, no-store');
      try {
        const actor = await requireUser(req);
        if (!actor) return res.sendStatus(401);
        return res.sendStatus(await decideKyc(actor, req.body));
      } catch {
        return res.sendStatus(503);
      }
    },
  );
}
