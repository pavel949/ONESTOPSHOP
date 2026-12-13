import type { Journey } from '../../server/journey';
import type { Results } from './businessResults';
import { channelResult } from './channelResult';

export const phaseNames = {
  lead: 'Обращения',
  slot: 'Резервы',
  open: 'В работе',
  review: 'Проверить',
  debt: 'Есть долг',
  settled: 'Начислено',
  closed: 'Отменено или закрыто',
};
export function funnel(rows: Journey[], data: Results) {
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const lines = new Map<string, Results['report']['rows']>();
  const costs = new Map<string, Results['costs']>();
  for (const x of data.report.rows) {
    const k = x.orderSource + '_' + x.orderId;
    const list = lines.get(k) || [];
    list.push(x);
    lines.set(k, list);
  }
  for (const c of data.costs) {
    const k = c.source + '_' + c.refId;
    const list = costs.get(k) || [];
    list.push(c);
    costs.set(k, list);
  }
  return rows.map((r) => {
    const lead = byKey.get(r.lead);
    const [origin, campaign] = (
      (lead?.client === r.client && lead?.touch) ||
      r.touch ||
      '-:-'
    ).split(':');
    const info = lines.get(r.key) || [];
    const expenses = costs.get(r.key) || [];
    const x = channelResult(r, {
      ...data,
      report: { ...data.report, rows: info },
      costs: expenses,
    });
    const closed =
      ['cancelled', 'refunded', 'closed', 'lost', 'rejected'].includes(
        r.stage,
      ) ||
      (r.source === 'slotReservations' && r.stage === 'completed');
    const inquiry = ['enquiries', 'investmentInquiries'].includes(r.source);
    const phase: keyof typeof phaseNames =
      r.stage === 'disputed' || info.some(line=>line.payoutBlocked||line.state==='disputed')
        ? 'review'
        : ['resolved', 'not_provided'].includes(r.stage)
          ? 'closed'
          : info.length && !x
            ? 'review'
            : x?.earned
              ? x.due > 0
                ? 'debt'
                : 'settled'
              : closed
                ? 'closed'
                : inquiry
                  ? 'lead'
                  : r.source === 'slotReservations'
                    ? 'slot'
                    : 'open';
    return { r, phase, origin, campaign, x, expenses };
  });
}
export function campaigns(list: ReturnType<typeof funnel>) {
  const totals = new Map<
    string,
    {
      orders: number;
      clients: Set<string>;
      spend: number;
      beforeAds: number;
      missing: number;
    }
  >();
  for (const { r, x, origin, campaign, expenses } of list) {
    if (
      ['enquiries', 'investmentInquiries', 'slotReservations'].includes(
        r.source,
      )
    )
      continue;
    const key = origin + ' / ' + campaign;
    const t = totals.get(key) || {
      orders: 0,
      clients: new Set<string>(),
      spend: 0,
      beforeAds: 0,
      missing: 0,
    };
    const approved = expenses.filter((c) =>
      ['approved', 'paid'].includes(c.state),
    );
    const ads = approved
      .filter((c) => c.category === 'marketing')
      .reduce((s, c) => s + c.amountCents, 0);
    t.spend += ads;
    t.beforeAds -= approved
      .filter((c) => c.category !== 'marketing')
      .reduce((s, c) => s + c.amountCents, 0);
    if (x?.earned && r.revision) {
      t.orders++;
      t.beforeAds += x.fee - x.share;
      if (r.client && x.received > 0) t.clients.add(r.client);
    } else if (!x || x.earned) t.missing++;
    totals.set(key, t);
  }
  return Array.from(totals.entries());
}
