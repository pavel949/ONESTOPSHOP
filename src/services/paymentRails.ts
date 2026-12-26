import { useEffect, useState } from 'react';
import type { BankAccount } from '../domain/bankAccount';
import {
  getThbPerUsd,
  isValidThbPerUsd,
  setRuntimeThbPerUsd,
  subscribeThbPerUsd,
} from '../domain/seasonRules';

export type BankWireDetails = BankAccount;

export interface PaymentRails {
  thbPerUsd: number;
  promptPay: boolean;
  bankWire: BankWireDetails | null;
  demo: boolean;
  managerInvoice: boolean;
  directSupplier: boolean;
  card: boolean;
  layantaraLive?: boolean;
}

export function isDemoBankAccount(bank: BankWireDetails | null | undefined): boolean {
  if (!bank) return false;
  return (
    /demo|sandbox/i.test(bank.bankName) ||
    bank.swiftCode === 'DEMOTHBK' ||
    bank.accountNumber === '000-0-00000-0'
  );
}

// Missing configuration must never expose demo accounts or unconfigured payment methods.
function fallbackRails(): PaymentRails {
  return {
    thbPerUsd: getThbPerUsd(),
    promptPay: false,
    bankWire: null,
    demo: false,
    directSupplier: false,
    managerInvoice: false,
    card: false,
  };
}

let cached: Promise<PaymentRails> | null = null;

export function invalidatePaymentRailsCache(refreshServer = false): void {
  cached = null;
  if (refreshServer) {
    void loadPaymentRails(true);
  }
}

export function loadPaymentRails(refresh = false): Promise<PaymentRails> {
  if (!cached || refresh) {
    const url = refresh ? '/api/public-config?refresh=1' : '/api/public-config';
    const pending: Promise<PaymentRails> = fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { paymentRails?: PaymentRails } | null) => {
        // A slow pre-refresh response must never put a previous rate back into checkout.
        if (cached !== pending) return cached ?? fallbackRails();
        const rails = cfg?.paymentRails;
        if (!rails || !isValidThbPerUsd(rails.thbPerUsd)) throw new Error('Invalid payment configuration');
        setRuntimeThbPerUsd(rails.thbPerUsd);
        return rails;
      })
      .catch(() => {
        if (cached !== pending) return cached ?? fallbackRails();
        cached = null;
        return fallbackRails();
      });
    cached = pending;
  }
  return cached;
}

export function usePaymentRails(): PaymentRails {
  const [rails, setRails] = useState<PaymentRails>(fallbackRails);
  useEffect(() => {
    let alive = true;
    loadPaymentRails().then((r) => alive && setRails(r));
    const unsubscribe = subscribeThbPerUsd((rate) => {
      if (alive) {
        setRails((prev) => (prev.thbPerUsd === rate ? prev : { ...prev, thbPerUsd: rate }));
      }
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);
  return rails;
}
