import { useEffect, useState } from 'react';
import {
  getThbPerUsd,
  isValidThbPerUsd,
  setRuntimeThbPerUsd,
  subscribeThbPerUsd,
} from '../domain/seasonRules';

export interface BankWireDetails {
  bankName: string;
  swiftCode: string;
  accountName: string;
  accountNumber: string;
}

export interface PaymentRails {
  thbPerUsd: number;
  promptPay: boolean;
  bankWire: BankWireDetails | null;
  demo: boolean;
  managerInvoice: boolean;
  directSupplier: boolean;
  card: boolean;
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
    cached = fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { paymentRails?: PaymentRails } | null) => {
        const rails = cfg?.paymentRails;
        if (!rails) return Promise.reject();
        if (isValidThbPerUsd(rails.thbPerUsd)) {
          setRuntimeThbPerUsd(rails.thbPerUsd);
        }
        return rails;
      })
      .catch(() => {
        cached = null;
        return fallbackRails();
      });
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
