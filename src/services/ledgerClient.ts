import { firebase } from '../firebaseLazy';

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
    loaded = firebase().then(({ fs: { doc, getDoc }, db }) => getDoc(doc(db, 'appMeta', 'ledger')))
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
  const { auth } = await firebase();
  const token = await auth.currentUser?.getIdToken().catch(() => null);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

type SettlementState =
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
  if (!sessionId || !sessionId.startsWith('chk_')) return { state: 'client_mode' };
  let result: SettlementResult;
  try {
    const res = await fetch('/api/ledger/settle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ sessionId }),
    });
    result = (await res.json()) as SettlementResult;
    if (!res.ok || !['escrow', 'awaiting_payment', 'awaiting_transfer', 'incomplete', 'review'].includes(result.state)) {
      throw new Error('Invalid settlement response');
    }
  } catch {
    result = { state: 'review', message: 'Order saved. Payment has not been confirmed. Check your invoices before retrying.' };
  }
  if (result.state !== 'incomplete') listeners.forEach((cb) => cb(sessionId, result));
  return result;
}

/** Opens Stripe Checkout created server-side from the stored invoices. */
export async function payWithStripe(sessionId: string): Promise<void> {
  const res = await fetch('/api/ledger/pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ sessionId }),
  });
  const json = (await res.json()) as { url?: string; error?: string };
  if (!res.ok || typeof json.url !== "string" || !json.url.startsWith("https://checkout.stripe.com/")) throw new Error(json.error || 'Payment could not be started');
  window.location.assign(json.url);
}

/** Closes an order on the company's own listing: the supplier share stays with the company. */
export async function settleOwnListing(invoiceId: string): Promise<void> {
  const res = await fetch('/api/ledger/release', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ invoiceId, companyOwned: true }),
  });
  if (!res.ok || (await res.json().catch(() => null))?.retained !== true) throw new Error('Own listing settlement not confirmed');
}

/** Server-side money movement for escrowed invoices: refund the payer, or release to the partner. */
export async function settleEscrowOnServer(invoiceId: string, action: 'refund' | 'release' | 'cancel-unpaid', refundReference?: string): Promise<void> {
  const res = await fetch(`/api/ledger/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ invoiceId, ...(action === 'refund' && refundReference ? { refundReference } : {}) }),
  });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  const flag = { refund: 'refunded', release: 'released', 'cancel-unpaid': 'cancelled' }[action];
  if (!res.ok || json?.[flag] !== true) {
    throw new Error(typeof json?.error === 'string' ? json.error : 'Payment operation not confirmed. Refresh your invoices.');
  }
}
