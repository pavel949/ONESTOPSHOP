import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

/**
 * Client view of the server settlement ledger. When the server ledger is enforced, the browser
 * only reserves (booking `pending`, invoice `unpaid`); the server moves money into escrow.
 */
// A commercial build never grants itself settlement on missing or delayed metadata.
const serverOnly = import.meta.env?.PROD === true;
let enforced = serverOnly;
let loaded: Promise<boolean> | null = null;

export function loadLedgerMode(): Promise<boolean> {
  if (serverOnly) return Promise.resolve(true);
  if (!loaded) {
    loaded = getDoc(doc(db, 'appMeta', 'ledger'))
      .then((snap) => (enforced = Boolean(snap.exists() && snap.data()?.serverEnforced === true)))
      .catch(() => (enforced = false));
  }
  return loaded;
}

/** Synchronous read for booking writers; call loadLedgerMode() at app start. */
export function ledgerEnforced(): boolean {
  return enforced;
}

export async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export type SettlementState =
  | 'escrow'
  | 'awaiting_payment'
  | 'awaiting_transfer'
  | 'incomplete'
  | 'review'
  | 'not_found'
  | 'client_mode';

export interface SettlementResult {
  state: SettlementState;
  message?: string;
}

const listeners = new Set<(sessionId: string, result: SettlementResult) => void>();

/** UI subscribes to show "complete payment" prompts after a reservation. */
export function onSettlement(cb: (sessionId: string, result: SettlementResult) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Asks the server to settle every invoice written under a payment session. Idempotent. */
export async function settleWithLedger(sessionId?: string): Promise<SettlementResult> {
  if (!enforced || !sessionId || !sessionId.startsWith('chk_')) return { state: 'client_mode' };
  try {
    const res = await fetch('/api/ledger/settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ sessionId }),
    });
    const result = (await res.json()) as SettlementResult;
    if (result.state !== 'incomplete') listeners.forEach((cb) => cb(sessionId, result));
    return result;
  } catch {
    return { state: 'review', message: 'Settlement service unreachable' };
  }
}

/** Opens Stripe Checkout created server-side from the stored invoices. */
export async function payWithStripe(sessionId: string): Promise<void> {
  const res = await fetch('/api/ledger/pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ sessionId }),
  });
  const json = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || !json.url) throw new Error(json.error || 'Payment could not be started');
  window.location.assign(json.url);
}

/** Server-side money movement for escrowed invoices: refund the payer, or release to the partner. */
export async function settleEscrowOnServer(invoiceId: string, action: 'refund' | 'release'): Promise<void> {
  const res = await fetch(`/api/ledger/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ invoiceId }),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(json.error || `Could not ${action} the payment`);
  }
}
