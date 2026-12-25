import type { Express, Request } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { readBankAccount, type BankAccount } from '../src/domain/bankAccount';
import { bankWireDetails } from './paymentConfig';

/** The owner's saved account first, then the older server environment. */
export async function loadBankWire(db: Firestore | null): Promise<BankAccount | null> {
  if (db) {
    try {
      const saved = readBankAccount((await db.collection('platformRegistries').doc('bankWire').get()).get('payload'));
      if (saved) return saved;
    } catch {
      // An unreadable registry must not silently redirect money to an older account.
      return null;
    }
  }
  return bankWireDetails();
}

/** Lets a guest come back to an unpaid invoice: amount, reference and account stay available in the cabinet. */
export function registerManualPayment(app: Express, deps: {
  db: () => Firestore | null;
  user: (req: Request) => Promise<{ uid: string } | null>;
}) {
  app.post('/api/payments/instructions', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const db = deps.db();
    if (!db) return res.sendStatus(503);
    const user = await deps.user(req);
    if (!user) return res.sendStatus(401);
    const id = String(req.body?.sessionId || '');
    if (!/^chk_[a-zA-Z0-9_]{6,60}$/.test(id)) return res.sendStatus(400);
    const session = (await db.collection('paymentSessions').doc(id).get()).data();
    if (!session || session.uid !== user.uid || !['bank_wire', 'manager_invoice'].includes(session.paymentMethod))
      return res.sendStatus(404);
    if (session.status !== 'open') return res.sendStatus(409);
    return res.json({
      reference: id,
      amountUsd: session.netAmountUsd,
      amountThb: session.thbAmount ?? null,
      bank: session.paymentMethod === 'bank_wire' ? await loadBankWire(db) : null,
    });
  });
}
