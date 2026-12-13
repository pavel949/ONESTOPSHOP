// A blank price is never replaced with the buyer's budget. Accept both UI locales.
export function saleHundredths(input: string) {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!match) return 0;
  const value = Number(match[1] + (match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(value) ? value : 0;
}
