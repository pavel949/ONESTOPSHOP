import { createHash } from 'node:crypto';
import type { Express } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { isLedgerAdmin, ledgerDb, requireUser, settlementReady } from './ledger';

const outcomes = ['reconciled', 'escalated', 'correction_required'] as const;
type Outcome = (typeof outcomes)[number];
type Command =
  | { id: string; action: 'claim' }
  | { id: string; action: 'document'; outcome: Outcome; reference: string };

function parseCommand(body: unknown): Command | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const { id, action, outcome, reference } = body as Record<string, unknown>;
  if (typeof id !== 'string' || !/^evt_[a-zA-Z0-9_-]{1,200}$/.test(id)) return null;
  if (action === 'claim' && Object.keys(body).length === 2) return { id, action };
  if (action !== 'document' || Object.keys(body).length !== 4 ||
      !outcomes.some(value => outcome === value) || typeof reference !== 'string' ||
      !/^[A-Za-z0-9][A-Za-z0-9._:/-]{3,99}$/.test(reference)) return null;
  return { id, action, outcome: outcome as Outcome, reference };
}

class WorkflowError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

// Serialize competing writes for the same review on one instance. Each caller
// still performs its own transactional authorization and replay checks. Other
// instances remain coordinated by Firestore, never by this local queue.
const pendingReviews = new Map<string, Promise<void>>();
async function serializeReview<T>(id: string, operation: () => Promise<T>): Promise<T> {
  const previous = pendingReviews.get(id) ?? Promise.resolve();
  const result = previous.then(operation);
  const tail = result.then(() => {}, () => {});
  pendingReviews.set(id, tail);
  try {
    return await result;
  } finally {
    if (pendingReviews.get(id) === tail) pendingReviews.delete(id);
  }
}

/**
 * Record an operator's assessment. The original case status and the financial
 * holds are independent of this workflow. No command here can release funds.
 */
async function applyCommand(db: Firestore, actor: { uid: string; email?: string }, cmd: Command) {
  const { id, action } = cmd;
  const ref = db.collection('stripeReviews').doc(id);
  return db.runTransaction(async tx => {
    const [admin, snapshot] = await tx.getAll(db.collection('admins').doc(actor.uid), ref);
    // Keep the role document in the read set so revocation aborts a concurrent write.
    if (admin.get('active') === false || (!admin.exists && !(await isLedgerAdmin(actor)))) {
      throw new WorkflowError(403, 'Administrator access required');
    }
    const review = snapshot.data();
    if (!review) throw new WorkflowError(404, 'Review not found');
    if (review.id !== id || !['open', 'unmatched'].includes(review.status)) {
      throw new WorkflowError(409, 'Review is not available');
    }
    const workflow = review.workflow ?? 'new';
    const at = FieldValue.serverTimestamp();
    const audit = db.collection('auditLog').doc('stripe_review_' + action + '_' + id);
    const entry = { reviewId: id, by: actor.uid, at, action: 'stripe_review_' + action, financialExecution: false };
    if (action === 'claim') {
      if (review.claimedBy === actor.uid && ['claimed', 'documented'].includes(workflow)) {
        return { id, workflow, duplicate: true };
      }
      if (workflow !== 'new' || review.claimedBy || review.documentedAt) {
        throw new WorkflowError(409, 'Review already assigned');
      }
      tx.update(ref, { workflow: 'claimed', claimedBy: actor.uid, claimedAt: at });
      tx.create(audit, entry);
      return { id, workflow: 'claimed', duplicate: false };
    }

    if (review.claimedBy !== actor.uid || !review.claimedAt) {
      throw new WorkflowError(409, 'Claim this review before documenting it');
    }
    const { reference, outcome } = cmd;
    // Preserve the original case-sensitive evidence ID, but reserve case variants together.
    const digest = createHash('sha256').update(reference.toUpperCase()).digest('hex');
    const proof = db.collection('stripeReviewReferences').doc(digest);
    const reservation = await tx.get(proof);
    if (workflow === 'documented' && review.documentedBy === actor.uid &&
        review.reference === reference && review.outcome === outcome && reservation.get('reviewId') === id) {
      return { id, workflow, duplicate: true };
    }
    if (workflow !== 'claimed' || review.documentedAt || reservation.exists) {
      throw new WorkflowError(409, 'Review or evidence reference already recorded');
    }
    tx.create(proof, { reviewId: id, by: actor.uid, at });
    tx.update(ref, { workflow: 'documented', documentedBy: actor.uid, documentedAt: at, outcome, reference });
    tx.create(audit, { ...entry, outcome, referenceHash: digest });
    return { id, workflow: 'documented', duplicate: false };
  });
}

export function registerReviewWorkflow(app: Express): void {
  app.post('/api/ledger/stripe-reviews/action', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    try {
      const db = ledgerDb();
      if (!db || !settlementReady()) return res.sendStatus(503);
      const user = await requireUser(req);
      if (!user) return res.sendStatus(401);
      if (!(await isLedgerAdmin(user))) return res.sendStatus(403);
      const command = parseCommand(req.body);
      if (!command) return res.status(400).json({ error: 'Invalid review action' });
      return res.json(await serializeReview(command.id, () => applyCommand(db, user, command)));
    } catch (error) {
      if (error instanceof WorkflowError) return res.status(error.status).json({ error: error.message });
      return res.status(503).json({ error: 'Review unavailable. Retry the same action.' });
    }
  });
}
