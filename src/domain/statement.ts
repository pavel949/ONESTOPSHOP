import { paymentReference } from './paymentReference';
export type StatementLine = {
  hash: string;
  day: string;
  amount: number;
  line: number;
};
export type Entry = {
  hash: string;
  day: string;
  amount: number;
  document: string;
  category: string;
  session?: string;
};
export const validMonth = (m: string) =>
  typeof m === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(m);
function validDate(s: string) {
  return (
    typeof s === 'string' &&
    /^20\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export async function parseStatement(
  text: string,
  month: string,
): Promise<StatementLine[]> {
  const lines = text
    .replace(/^\uFEFF/, '')
    .trimEnd()
    .split(/\r?\n/);
  if (
    !validMonth(month) ||
    text.length > 1000000 ||
    lines.length < 2 ||
    lines.length > 3001
  )
    throw Error(
      'Проверьте месяц и размер файла. Допустимо от 1 до 3000 операций.',
    );
  const delimiter = lines[0].includes(';') ? ';' : ',';
  const fields = (v: string) =>
    v.split(delimiter).map((x) => x.trim().replace(/^"([^"]*)"$/, '$1'));
  const header = fields(lines[0]).map((x) => x.toLowerCase());
  if (
    header.length !== 4 ||
    !['reference', 'date', 'amount', 'currency'].every((x) =>
      header.includes(x),
    )
  )
    throw Error('Нужны только колонки reference,date,amount,currency');
  return Promise.all(
    lines.slice(1).map(async (s, i) => {
      const cols = fields(s);
      const get = (x: string) => cols[header.indexOf(x)] || '';
      const reference = paymentReference(get('reference')).replace(/ /g, '');
      const day = get('date'),
        raw = get('amount');
      const [whole, fraction = ""] = raw.split(".");
      const amount = Number(whole + fraction.padEnd(2, "0"));
      if (
        cols.length !== 4 ||
        !reference ||
        !validDate(day) ||
        !day.startsWith(month) ||
        get('currency') !== 'USD' ||
        !/^[-+]?\d+(\.\d{1,2})?$/.test(raw) ||
        !amount ||
        !Number.isSafeInteger(amount)
      )
        throw Error('Проверьте строку ' + (i + 2));
      const bytes = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(reference),
      );
      const hash = Array.from(new Uint8Array(bytes), (b) =>
        b.toString(16).padStart(2, '0'),
      ).join('');
      return { hash, day, amount, line: i + 2 };
    }),
  );
}
const add = (a: number, b: number) => {
  if (!Number.isSafeInteger(a + b)) throw Error('overflow');
  return a + b;
};
export function compareCash(
  entries: Entry[],
  statement: StatementLine[],
  month: string,
) {
  if (
    !validMonth(month) ||
    !Array.isArray(statement) ||
    statement.length > 3000
  )
    throw Error('input');
  const index = new Map<string, { books: Entry[]; bank: StatementLine[] }>();
  function bucket(key: string) {
    if (typeof key !== 'string' || !/^[a-f0-9]{64}$/.test(key))
      throw Error('input');
    if (!index.has(key)) index.set(key, { books: [], bank: [] });
    return index.get(key)!;
  }
  for (const row of entries) bucket(row.hash).books.push(row);
  for (const [n, row] of statement.entries()) {
    if (
      !row ||
      !validDate(row.day) ||
      !row.day.startsWith(month) ||
      !Number.isSafeInteger(row.amount) ||
      row.amount === 0 ||
      row.line !== n + 2
    )
      throw Error('input');
    bucket(row.hash).bank.push(row);
  }
  let credits = 0,
    debits = 0,
    statementNet = 0,
    matched = 0;
  const differences = [];
  const categories: Record<string, number> = {};
  for (const [hash, { books, bank }] of index) {
    const here = books.filter((x) => x.day.startsWith(month));
    if (!here.length && !bank.length) continue;
    const amount = here.reduce((s, x) => add(s, x.amount), 0);
    for (const x of here) {
      categories[x.category] = add(categories[x.category] || 0, x.amount);
      if (x.amount > 0) credits = add(credits, x.amount);
      else debits = add(debits, -x.amount);
    }
    for (const x of bank) statementNet = add(statementNet, x.amount);
    const group = books[0];
    const singleReceipt =
      !!group?.session &&
      books.every(
        (x) =>
          x.category === 'receipt' &&
          x.session === group.session &&
          x.day === group.day,
      ) &&
      new Set(books.map((x) => x.document)).size === books.length;
    const issue =
      bank.length > 1 || (books.length > 1 && !singleReceipt)
        ? 'duplicate'
        : !books.length
          ? 'missingLedger'
          : !bank.length
            ? 'missingStatement'
            : !here.length || bank[0].day !== group.day
              ? 'date'
              : amount !== bank[0].amount
                ? 'amount'
                : '';
    if (issue)
      differences.push({
        issue,
        ref: hash.slice(0, 12),
        documents: books.map((b) => b.category + '/' + b.document),
        expected: amount,
        lines: bank.map((x) => x.line),
        actual: bank.reduce((s, x) => add(s, x.amount), 0),
      });
    else matched++;
  }
  return {
    credits,
    debits,
    net: add(credits, -debits),
    statementNet,
    matched,
    differences,
    categories,
  };
}
