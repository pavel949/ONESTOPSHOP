import type { BusinessReport } from '../../server/businessReport';
import type { BusinessContract } from './businessContracts';

export type Agreement = Pick<
  BusinessContract,
  | 'assetId'
  | 'assetSource'
  | 'counterparty'
  | 'title'
  | 'reference'
  | 'start'
  | 'end'
  | 'mode'
  | 'ownerId'
  | 'revision'
  | 'rateBps'
  | 'id'
>;
export type Expense = {
  allocations?: { contractId: string; revision: number; amountCents: number }[];
  id: string;
  date: string;
  paidDate?: string;
  amountCents: number;
  category: string;
  source: string;
  refId: string;
  state: string;
};
export type OrderInfo={key:string;customer:string;name:string;item:string;vertical:string;title:string;unit:string;state:string;date:string}
export type Results = {
  orders?: OrderInfo[] | null;
  report: BusinessReport;
  contracts: Agreement[];
  costs: Expense[];
};
export const models = {
  owned: 'Свой бизнес',
  managed: 'В управлении',
  partner: 'Партнёры',
  unmatched: 'Без привязки',
};
export type Model = keyof typeof models;
type Line = BusinessReport['rows'][number];
const cents = (usd: number) => {
  const c = Math.round(usd * 100);
  if (!Number.isSafeInteger(c) || Math.abs(c - usd * 100) > 0.0001)
    throw Error('amount');
  return c;
};
const key = (source: string, id: string) => source + ':' + id;
const add = (total: number, amount: number) => {
  if (!Number.isSafeInteger(total + amount)) throw Error('overflow');
  return total + amount;
};
export function results(data: Results, month: string, model: Model | '') {
  const assets = new Map<string, Agreement[]>();
  for (const c of data.contracts) {
    const k = key(c.assetSource, c.assetId);
    assets.set(k, [...(assets.get(k) ?? []), c]);
  }
  function resolve(
    source: string | undefined,
    id: string | undefined,
    day?: string,
    owner?: string,
  ) {
    if (!source || !id || !day) return;
    const matches = assets
      .get(key(source, id))
      ?.filter(
        (c) =>
          c.start <= day && c.end >= day && (!owner || c.ownerId === owner),
      );
    if (matches?.length === 1) return matches[0];
  }
  function recognized(r: Line) {
    return (
      !r.review &&
      (r.source === 'offline'
        ? ['queued', 'closed', 'sent'].includes(r.state)
        : r.source === 'sale'
          ? r.state === 'received'
          : r.state === 'approved')
    );
  }
  // Detect ambiguous postings before period or model filters can split them.
  const linked = new Set<string>(), duplicates = new Set<string>();
  for (const r of data.report.rows) {
    if (!r.orderId) continue;
    const id = key(r.orderSource, r.orderId);
    if (linked.has(id)) duplicates.add(id);
    linked.add(id);
  }
  const rows = data.report.rows.map((r) => {
    const contract = resolve(r.assetSource, r.assetId, r.date, r.partnerId);
    const review = r.review || duplicates.has(key(r.orderSource,r.orderId));
    const earned = !review && recognized(r);
    return {
      ...r,
      review,
      contract,
      mode: contract?.mode ?? 'unmatched',
      earned,
      fee: earned ? cents(r.feeUsd) : 0,
    };
  });
  const inPeriod = (day?: string) => !month || day?.slice(0, 7) === month;
  const cashEvents=rows.flatMap(r=>{
    if(r.review)return []
    return (r.movements??[]).filter(e=>inPeriod(e.day)).flatMap(e=>{
      // If there is no accrual (e.g. refunded before release), match the contract
      // on the receipt date. A later refund belongs to the same partner.
      const mode=r.contract?.mode??resolve(r.assetSource,r.assetId,r.firstReceiptAt?.slice(0,10)??e.day,r.partnerId)?.mode??'unmatched'
      return model&&mode!==model?[]:[{...e,order:key(r.orderSource,r.orderId)}]
    })
  }).sort((a,b)=>b.day.localeCompare(a.day))
  const cashByDate={inflow:0,outflow:0,net:0,events:cashEvents}
  for(const event of cashEvents){
    if(event.amount>0)cashByDate.inflow=add(cashByDate.inflow,event.amount)
    else cashByDate.outflow=add(cashByDate.outflow,-event.amount)
    cashByDate.net=add(cashByDate.net,event.amount)
  }
  // The order cohort below shows current net fees. This journal instead keeps
  // the original accrual and books subsequent credits in their own UTC month.
  type Posting = { order: string; day: string; amount: number; category: 'accrual' | 'feeCredit' };
  const postings: Posting[] = [];
  const missingEvidence: string[] = [];
  for (const r of rows) {
    if (r.review || (model && r.mode !== model)) continue;
    const order = key(r.orderSource, r.orderId);
    const post = (day: string, amount: number, category: Posting['category']) => {
      if (amount && inPeriod(day)) postings.push({ order, day, amount, category });
    };
    if (r.source === 'sale' && r.state === 'reversed') {
      const received = r.movements?.filter(e => e.category === 'sale') ?? [];
      const voided = r.movements?.filter(e => e.category === 'reversal') ?? [];
      if (received.length !== 1 || voided.length !== 1 ||
          received[0].amount <= 0 || received[0].amount !== -voided[0].amount ||
          received[0].day > voided[0].day) {
        missingEvidence.push(order);
        continue;
      }
      post(received[0].day, received[0].amount, 'accrual');
      post(voided[0].day, voided[0].amount, 'feeCredit');
    } else if (r.earned && r.date) {
      if (r.source === 'offline' && r.originalFeeCents !== undefined && r.originalFeeCents !== r.fee) {
        const refunds = r.movements?.filter(e => e.category === 'refund') ?? [];
        const reduction = r.originalFeeCents - r.fee;
        if (refunds.length !== 1 || !Number.isSafeInteger(reduction) ||
            reduction < 0 || reduction > -refunds[0].amount) {
          missingEvidence.push(order);
          continue;
        }
        // A credit before release reduces the first accrual directly.
        if (refunds[0].day > r.date) {
          post(r.date, r.originalFeeCents, 'accrual');
          post(refunds[0].day, -reduction, 'feeCredit');
          continue;
        }
      }
      post(r.date, r.fee, 'accrual');
    }
  }
  const journal = [...cashEvents, ...postings].sort((a,b) => b.day.localeCompare(a.day));
  const lines = rows.filter(
    (r) => inPeriod(r.date) && (!model || r.mode === model),
  );
  // Keep ambiguous multi-line orders unassigned instead of guessing a contract.
  const orderIndex = new Map<string, (typeof rows)[number] | null>();
  for (const row of rows) {
    const id = key(row.orderSource, row.orderId);
    orderIndex.set(id, orderIndex.has(id) ? null : row);
  }
  const byAgreement = new Map(data.contracts.map((c) => [c.id, c]));
  const costs = data.costs
    .filter((c) => ['approved', 'paid'].includes(c.state) && inPeriod(c.date))
    .flatMap<Expense & { contract: Agreement | undefined; mode: Model }>(
      (c) => {
        if (c.allocations?.length) {
          return c.allocations.map((part) => {
            const a = byAgreement.get(part.contractId);
            const contract =
              a &&
              a.revision === part.revision &&
              a.start <= c.date &&
              c.date <= a.end
                ? a
                : undefined;
            const { allocations, ...cost } = c;
            return {
              ...cost,
              id: c.id + '/' + part.contractId,
              amountCents: part.amountCents,
              contract,
              mode: contract?.mode ?? ('unmatched' as const),
            };
          });
        }
        const id = key(c.source, c.refId);
        const contract =
          c.refId && orderIndex.has(id)
            ? orderIndex.get(id)?.contract
            : resolve(c.source, c.refId, c.date);
        return { ...c, contract, mode: contract?.mode ?? 'unmatched' };
      },
    )
    .filter((c) => !model || c.mode === model);
  const income = lines.reduce((sum, r) => add(sum, r.fee), 0);
  const out = costs.reduce((sum, c) => add(sum, c.amountCents), 0);
  const byChannel = new Map(
    rows.map((r) => [r.orderSource + '_' + r.orderId, r.mode]),
  );
  const partnerExpense = (data.report.agents?.shares ?? [])
    .filter(
      (s) => inPeriod(s.date) && (!model || byChannel.get(s.key) === model),
    )
    .reduce((sum, s) => add(sum, s.amount), 0);
  const due = data.report.direct.dueUsd;
  const failures = rows.filter((r) => r.review || (r.earned && !r.date));
  const excluded = failures.length + data.report.unassignedCount;
  return {
    lines,
    costs,
    cashByDate,
    journal,
    missingEvidence,
    income,
    out,
    margin: add(income, -out),
    partnerExpense,
    afterPartners:
      excluded || data.report.agents?.errors.length || !data.report.agents
        ? null
        : add(add(income, -out), -partnerExpense),
    excluded,
    failures,
    due,
  };
}


export function reconcile(journal: ReturnType<typeof results>['journal'], order: string) {
  const id = order.trim();
  const events = journal.filter(e => !id || e.order === id ||
    e.order.slice(e.order.indexOf(':') + 1) === id);
  let accrued = 0, credits = 0, inflow = 0, outflow = 0;
  for (const e of events) {
    if (e.category === 'accrual') accrued = add(accrued, e.amount);
    else if (e.category === 'feeCredit') credits = add(credits, -e.amount);
    else if (e.amount > 0) inflow = add(inflow, e.amount);
    else outflow = add(outflow, -e.amount);
  }
  return { events, accrued, credits, earned: add(accrued, -credits),
    inflow, outflow, net: add(inflow, -outflow) };
}
