/**
 * Where the guest sends money. Saved by the platform owner in the console
 * (`platformRegistries/bankWire`), never written in code.
 */
export type BankAccount = {
  bankName: string;
  accountName: string;
  accountNumber: string;
  /** Needed only for transfers from abroad. */
  swiftCode: string;
  /** Currency of the account: the guest is asked for exactly this sum. */
  currency?: 'THB' | 'USD';
};

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** Returns a complete account or null: half-filled details must never reach a guest. */
export function readBankAccount(raw: unknown): BankAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const account = {
    bankName: text(r.bankName, 80),
    accountName: text(r.accountName, 120),
    accountNumber: text(r.accountNumber, 40),
    swiftCode: text(r.swiftCode, 11).toUpperCase(),
    currency: r.currency === 'USD' ? ('USD' as const) : ('THB' as const),
  };
  if (account.bankName.length < 2 || account.accountName.length < 2) return null;
  if (!/^[A-Z0-9][A-Z0-9 -]{4,38}$/i.test(account.accountNumber)) return null;
  if (account.swiftCode && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(account.swiftCode)) return null;
  return account;
}

/** What to transfer, in the currency of the account. */
export const transferAmount = (account: Pick<BankAccount, 'currency'> | null | undefined, usd: number, thb: number) =>
  account?.currency === 'THB' && thb > 0
    ? { value: thb, currency: 'THB' as const }
    : { value: usd, currency: 'USD' as const };
