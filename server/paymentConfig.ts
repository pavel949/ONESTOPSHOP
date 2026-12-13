import {THB_PER_USD} from '../src/domain/seasonRules';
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

/** THB per 1 USD, used for display and the PromptPay amount. Set THB_PER_USD to the rate you settle at. */
export function thbPerUsd(): number {
  const raw = Number(process.env.THB_PER_USD);
  return Number.isFinite(raw) && raw >= 10 && raw <= 100 ? raw : THB_PER_USD;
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

export function publicPaymentRails() {
  return {
    thbPerUsd: thbPerUsd(),
    promptPay: promptPayId() !== null,
    bankWire: bankWireDetails(),
    demo: !isProduction(),
  };
}

// USD remains the settlement currency. Keep the display quote at session creation.
export function checkoutFx(netUsd: number, shortStay: boolean) {
  const rate = shortStay ? THB_PER_USD : thbPerUsd();
  const cents = Math.round(netUsd * 100);
  return { thbPerUsd: rate, thbAmount: Math.round(cents * rate) / 100 };
}
