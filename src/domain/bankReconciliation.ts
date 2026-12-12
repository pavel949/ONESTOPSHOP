import type { DirectOrder } from './direct';
import { cents, reconciles } from './directReport';

export const statementLimit = 2 * 1024 * 1024;
export class StatementError extends Error {
  constructor(public readonly line: number) {
    super('Invalid statement');
  }
}
type BankCredit = { reference: string; amount: number; date: string; line: number };
type LedgerEntry = { id: string; amount: number; date: string; claim: boolean; invalid: boolean };
type State =
  'duplicate' | 'invalid' | 'missingBank' | 'missingLedger' | 'amount' | 'month' | 'claim' | 'matched';
export type Difference = { reference: string; state: State; bank: BankCredit[]; ledger: LedgerEntry[] };

const normalize = (v: string) => v.trim().replace(/ +/g, ' ').toUpperCase();
const validReference = /^[A-Z0-9][A-Z0-9 ./_:-]{3,127}$/;

// Narrow statement format: no narrative or personal columns. A quoted field may
// not contain separators or quotes because none of the four values can.
export function parseCredits(text: string): BankCredit[] {
  if (text.length > statementLimit) throw new StatementError(0);
  const lines = text
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r?\n/);
  if (lines.length < 2 || lines.length > 10001) throw new StatementError(0);
  const delimiter = lines[0].includes(';') ? ';' : ',';
  const fields = (line: string) =>
    line.split(delimiter).map((v) =>
      v
        .trim()
        .replace(/^"([^"]*)"$/, '$1')
        .trim(),
    );
  const keys = fields(lines[0]).map((k) => k.toLowerCase());
  if (keys.length !== 4 || !['reference', 'date', 'currency', 'amount'].every((k) => keys.includes(k)))
    throw new StatementError(1);
  return lines.slice(1).map((raw, i) => {
    const line = i + 2;
    const values = fields(raw);
    const get = (key: string) => values[keys.indexOf(key)] ?? '';
    const date = get('date');
    const reference = normalize(get('reference'));
    const value = get('amount');
    const [whole, fraction = ''] = value.split('.');
    const amount = Number(whole + fraction.padEnd(2, '0'));
    if (
      values.length !== 4 ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      !validReference.test(reference) ||
      get('currency').toUpperCase() !== 'USD' ||
      !/^\d+(?:\.\d{1,2})?$/.test(value) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0
    )
      throw new StatementError(line);
    return { reference, date, amount, line };
  });
}

export function reconcileCredits(rows: DirectOrder[], credits: BankCredit[], month = '') {
  const index = new Map<string, { bank: BankCredit[]; ledger: LedgerEntry[] }>();
  function bucket(key: string) {
    if (!index.has(key)) index.set(key, { bank: [], ledger: [] });
    return index.get(key)!;
  }
  for (const c of credits) bucket(c.reference).bank.push(c);
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.id, (counts.get(r.id) ?? 0) + 1);
  let invalidOrders = 0;
  for (const r of rows) {
    const invalid = counts.get(r.id)! > 1 || !reconciles(r);
    if (invalid) invalidOrders++;
    const add = (receipt: DirectOrder['claim'], at?: string) => {
      if (typeof receipt?.reference !== 'string') return;
      const date = at && Number.isFinite(Date.parse(at)) ? new Date(at).toISOString().slice(0, 10) : '';
      bucket(normalize(receipt.reference)).ledger.push({
        id: r.id,
        amount: invalid ? 0 : cents(receipt.amountUsd),
        date,
        claim: !at,
        invalid,
      });
    };
    if (Array.isArray(r.payments)) for (const p of r.payments) add(p, p?.at);
    if (r.claim) add(r.claim);
  }
  const differences: Difference[] = [];
  let matched = 0,
    matchedCents = 0;
  for (const [reference, { bank, ledger }] of index) {
    // Resolve duplicates across the entire snapshot before filtering by month.
    if (
      !bank.some((b) => b.date.startsWith(month)) &&
      !ledger.some((l) => !l.claim && l.date.startsWith(month))
    )
      continue;
    const state: State =
      bank.length > 1 || ledger.length > 1
        ? 'duplicate'
        : ledger[0]?.invalid
          ? 'invalid'
          : !bank.length
            ? 'missingBank'
            : !ledger.length
              ? 'missingLedger'
              : bank[0].amount !== ledger[0].amount
                ? 'amount'
                : ledger[0].claim
                  ? 'claim'
                  : bank[0].date.slice(0, 7) !== ledger[0].date.slice(0, 7)
                    ? 'month'
                    : 'matched';
    if (state === 'matched') {
      matched++;
      matchedCents += bank[0].amount;
      if (!Number.isSafeInteger(matchedCents)) throw new StatementError(bank[0].line);
    } else differences.push({ reference, state, bank, ledger });
  }
  return { matched, matchedCents, differences, invalidOrders };
}
