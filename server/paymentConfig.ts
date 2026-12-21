import type { Firestore } from 'firebase-admin/firestore';
import {
  DEFAULT_THB_PER_USD,
  isValidThbPerUsd,
  setRuntimeThbPerUsd,
} from '../src/domain/seasonRules';
/**
 * Payment rail configuration. Nothing here is a real account: production reads every value
 * from the environment, and a rail without complete settings is switched off instead of
 * showing made-up bank details to a customer.
 */
export interface BankWireDetails {
  bankName: string;
  swiftCode: string;
  accountName: string;
  accountNumber: string;
}

const isProduction = () => process.env.NODE_ENV === 'production';

const DEMO_BANK: BankWireDetails = {
  bankName: 'DEMO BANK (sandbox, not a real account)',
  swiftCode: 'DEMOTHBK',
  accountName: 'DEMO ONLY',
  accountNumber: '000-0-00000-0',
};

const DEMO_PROMPTPAY_ID = '0000000000000';
const FX_CACHE_TTL_MS = 30_000;

let cachedRegistryRate: { value: number | null; fetchedAt: number } | null = null;

export function invalidateServerFxCache(): void {
  cachedRegistryRate = null;
}

function envThbPerUsd(): number {
  const raw = Number(process.env.THB_PER_USD);
  return isValidThbPerUsd(raw) ? raw : DEFAULT_THB_PER_USD;
}

/**
 * Synchronous server FX rate helper: uses explicit override, fresh admin registry rate
 * (when resolved via resolveServerThbPerUsd), process.env.THB_PER_USD, or DEFAULT_THB_PER_USD.
 */
export function thbPerUsd(override?: unknown): number {
  if (isValidThbPerUsd(override)) return override;
  if (
    cachedRegistryRate &&
    Date.now() - cachedRegistryRate.fetchedAt < FX_CACHE_TTL_MS &&
    isValidThbPerUsd(cachedRegistryRate.value)
  ) {
    return cachedRegistryRate.value;
  }
  return envThbPerUsd();
}

/**
 * Authoritative async FX resolver for server routes.
 * Priority: Firestore platformRegistries/currencies (active THB entry) -> process.env.THB_PER_USD -> DEFAULT_THB_PER_USD.
 */
export async function resolveServerThbPerUsd(db?: Firestore | null): Promise<number> {
  const now = Date.now();
  if (cachedRegistryRate && now - cachedRegistryRate.fetchedAt < FX_CACHE_TTL_MS) {
    const rate = isValidThbPerUsd(cachedRegistryRate.value)
      ? cachedRegistryRate.value
      : envThbPerUsd();
    setRuntimeThbPerUsd(rate);
    return rate;
  }
  let registryRate: number | null = null;
  if (db) {
    try {
      const snap = await db.collection('platformRegistries').doc('currencies').get();
      const data = snap.data();
      const currencies = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.payload?.currencies)
          ? data.payload.currencies
          : null;
      if (currencies) {
        const thb = currencies.find(
          (entry: { code?: string; active?: boolean; ratePerUsd?: unknown }) =>
            String(entry?.code || '').toUpperCase() === 'THB' && entry?.active !== false,
        );
        const parsed = Number(thb?.ratePerUsd);
        if (isValidThbPerUsd(parsed)) {
          registryRate = parsed;
        }
      }
      cachedRegistryRate = { value: registryRate, fetchedAt: now };
    } catch {
      // Fall back to environment rate without caching transient failures
    }
  }
  const resolved = isValidThbPerUsd(registryRate) ? registryRate : envThbPerUsd();
  setRuntimeThbPerUsd(resolved);
  return resolved;
}

export function bankWireDetails(): BankWireDetails | null {
  const bankName = process.env.BANK_WIRE_BANK_NAME?.trim();
  const swiftCode = process.env.BANK_WIRE_SWIFT?.trim();
  const accountName = process.env.BANK_WIRE_ACCOUNT_NAME?.trim();
  const accountNumber = process.env.BANK_WIRE_ACCOUNT_NUMBER?.trim();
  if (bankName && swiftCode && accountName && accountNumber) {
    return { bankName, swiftCode, accountName, accountNumber };
  }
  return isProduction() ? null : DEMO_BANK;
}

/**
 * PromptPay is demo-only until the checkout renders a real scannable QR from the EMVCo payload;
 * the on-screen picture is a placeholder, so a live customer must never be asked to scan it.
 */
export function promptPayId(): string | null {
  return isProduction() ? null : DEMO_PROMPTPAY_ID;
}

export function publicPaymentRails(rateOverride?: number) {
  return {
    thbPerUsd: thbPerUsd(rateOverride),
    promptPay: promptPayId() !== null,
    bankWire: bankWireDetails(),
    demo: !isProduction(),
  };
}

// USD remains the settlement currency. Keep the display quote at session creation using the single live server rate.
export function checkoutFx(netUsd: number, _shortStay = false, rateOverride?: number) {
  const rate = thbPerUsd(rateOverride);
  const cents = Math.round(netUsd * 100);
  return { thbPerUsd: rate, thbAmount: Math.round(cents * rate) / 100 };
}
