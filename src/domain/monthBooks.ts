import type { BusinessReport, Movement } from '../../server/businessReport';
import type { Cost } from '../../server/businessCosts';
import { validMonth } from './statement';
const safe = (n: number) => {
  if (!Number.isSafeInteger(n)) throw Error('overflow');
  return n;
};
const cents = (usd: number) => safe(Math.round(usd * 100));
const sum = (values: number[]) => values.reduce((a, b) => safe(a + b), 0);
export function balanceInput(raw: string) {
  const value = raw.trim().replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(value))
    throw Error('Укажите оба остатка в USD с точностью до цента.');
  const [units, part = ''] = value.split('.');
  return safe(Number(units + part.padEnd(2, '0')));
}
export function monthBooks(
  month: string,
  books: BusinessReport,
  moves: Movement[],
  costs: Cost[],
) {
  if (!validMonth(month)) throw Error('input');
  const bucket = new Map<string, Movement[]>();
  const kind: Record<string, string> = {
    receipt: 'offline',
    payout: 'offline',
    refund: 'offline',
    recovery: 'offline',
    sale: 'sale',
    reversal: 'sale',
    collection: 'direct',
    cost: 'cost',
    agent: 'agent',
  };
  for (const m of moves) {
    if (!kind[m.category]) throw Error('unknown');
    if (m.day.slice(0, 7) > month) continue;
    const key = kind[m.category] + '/' + m.document;
    if (!bucket.has(key)) bucket.set(key, []);
    bucket.get(key)!.push(m);
  }
  const totals = () => ({
    income: 0,
    expense: 0,
    cash: 0,
    held: 0,
    payable: 0,
    due: 0,
    unpaid: 0,
  });
  const rows: (ReturnType<typeof totals> & { id: string; partner: string })[] =
    [];
  const holds: string[] = [];
  for (const r of books.rows) {
    if (r.review) continue;
    const id = r.source + '/' + r.id;
    const entries = bucket.get(id) ?? [];
    const current = entries.filter((x) => x.day.startsWith(month));
    const cash = sum(current.map((x) => x.amount)),
      cumulative = sum(entries.map((x) => x.amount));
    const accrued = !!r.date && r.date.slice(0, 7) <= month;
    const row = { ...totals(), cash, id, partner: r.partnerId || '' };
    if (r.source === 'sale') row.income = cash;
    if (r.source === 'direct') {
      const fee = accrued ? cents(r.feeUsd) : 0;
      row.due = safe(fee - cumulative);
      if (r.date?.startsWith(month)) row.income = fee;
    }
    if (r.source === 'offline') {
      if (r.payoutBlocked || r.state === 'disputed') holds.push(id);
      if (!accrued) row.held = cumulative;
      else {
        const original = r.originalFeeCents ?? cents(r.feeUsd);
        const correction = safe(cents(r.feeUsd) - original);
        const refunded = entries.some((e) => e.category === 'refund');
        const fee = safe(original + (refunded ? correction : 0));
        const kept = r.retainedCents ?? 0;
        row.payable = safe(cumulative - fee - kept);
        row.income = safe(
          (r.date!.startsWith(month) ? original + kept : 0) +
            (current.some((e) => e.category === 'refund') ? correction : 0),
        );
      }
    }
    if (row.held < 0 || row.payable < 0 || row.due < 0) holds.push(id);
    if (current.length || row.income || row.held || row.due || row.payable)
      rows.push(row);
  }
  for (const c of costs) {
    if (c.state === 'void' || c.date.slice(0, 7) > month) continue;
    const id = 'cost/' + c.id;
    if (c.state === 'submitted') {
      holds.push(id);
      continue;
    }
    const entries = bucket.get(id) ?? [];
    const cash = sum(
      entries.filter((x) => x.day.startsWith(month)).map((x) => x.amount),
    );
    const unpaid = safe(c.amountCents + sum(entries.map((x) => x.amount)));
    const expense = c.date.startsWith(month) ? c.amountCents : 0;
    if (cash || unpaid || expense)
      rows.push({ ...totals(), cash, unpaid, expense, id, partner: '' });
  }
  for(const issue of books.agents?.errors??[])holds.push('agent/'+issue);
  for(const share of books.agents?.shares??[]){
    if(share.date.slice(0,7)>month)continue;
    const expense=share.date.startsWith(month)?share.amount:0;
    const cash=share.paid?.startsWith(month)?-share.amount:0;
    const unpaid=share.paid&&share.paid.slice(0,7)<=month?0:share.amount;
    if(expense||cash||unpaid)rows.push({...totals(),id:'agent/'+share.key,partner:share.partner,expense,cash,unpaid});
  }
  rows.sort((a, b) => a.id.localeCompare(b.id));
  const all = totals(),
    partners = new Map<string, ReturnType<typeof totals>>();
  for (const row of rows) {
    const p = partners.get(row.partner) ?? totals();
    for (const k of Object.keys(all) as (keyof typeof all)[]) {
      p[k] = safe(p[k] + row[k]);
      all[k] = safe(all[k] + row[k]);
    }
    partners.set(row.partner, p);
  }
  const net = sum(
    moves.filter((x) => x.day.startsWith(month)).map((x) => x.amount),
  );
  if (all.cash !== net) holds.push('cash');
  return {
    summary: { ...all, margin: safe(all.income - all.expense) },
    holds,
    rows,
    partners: Array.from(partners, ([id, t]) => ({ id, ...t })),
  };
}
export function statementBalance(
  net: number,
  input: unknown,
  prior?: number,
  next?: number,
) {
  if (!input || typeof input !== 'object') throw Error('input');
  const { opening, closing } = input as Record<string, number>;
  if (!Number.isSafeInteger(opening) || !Number.isSafeInteger(closing))
    throw Error('input');
  return {
    opening,
    closing,
    valid:
      safe(opening + net) === closing &&
      (prior === undefined || prior === opening) &&
      (next === undefined || next === closing),
  };
}
