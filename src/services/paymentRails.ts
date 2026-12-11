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
}

/**
 * Until the server answers, show only the rails that are always safe (card, Apple Pay, invoice).
 * Offline previews (no server) keep the demo rails so the sandbox still shows every flow.
 */
const FALLBACK: PaymentRails = { thbPerUsd: 34.5, promptPay: false, bankWire: null, demo: false };
const OFFLINE_DEMO: PaymentRails = {
  thbPerUsd: 34.5,
  promptPay: true,
  bankWire: {
    bankName: 'DEMO BANK (sandbox, not a real account)',
    swiftCode: 'DEMOTHBK',
    accountName: 'DEMO ONLY',
    accountNumber: '000-0-00000-0',
  },
  demo: true,
};

let cached: Promise<PaymentRails> | null = null;

function loadRails(): Promise<PaymentRails> {
  if (!cached) {
    cached = fetch('/api/public-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { paymentRails?: PaymentRails } | null) => cfg?.paymentRails || OFFLINE_DEMO)
      .catch(() => OFFLINE_DEMO);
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
