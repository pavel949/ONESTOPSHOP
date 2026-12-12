import { useEffect, useState } from 'react';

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
const FALLBACK: PaymentRails = {
  thbPerUsd: 34.5, promptPay: false, bankWire: null, demo: false, directSupplier: false, managerInvoice: false, card: false,
};

let cached: Promise<PaymentRails> | null = null;

function loadRails(): Promise<PaymentRails> {
  if (!cached) {
    cached = fetch('/api/public-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { paymentRails?: PaymentRails } | null) => cfg?.paymentRails || Promise.reject())
      .catch(() => { cached = null; return FALLBACK; });
  }
  return cached;
}

export function usePaymentRails(): PaymentRails {
  const [rails, setRails] = useState<PaymentRails>(FALLBACK);
  useEffect(() => {
    let alive = true;
    loadRails().then((r) => alive && setRails(r));
    return () => {
      alive = false;
    };
  }, []);
  return rails;
}
