import type { Results } from './businessResults';
import type { funnel } from './funnel83';

// A platform receipt may be a commission paid by a supplier. It does not prove
// when the end customer paid the supplier. Count realized platform relationships.
export function acquisition(rows: ReturnType<typeof funnel>, data: Results) {
  const indexed = new Map(rows.map((item) => [item.r.key, item]));
  const ads = new Map<string, number>();
  const bucket = (row: (typeof rows)[number]) =>
    row.origin + ' / ' + row.campaign;
  let spend = 0,
    unallocated = 0,
    missing = data.report.unassignedCount || 0;
  for (const c of data.costs) {
    if (c.category !== 'marketing' || !['approved', 'paid'].includes(c.state))
      continue;
    spend += c.amountCents;
    const linked = indexed.get(c.source + '_' + c.refId);
    if (!linked) {
      unallocated += c.amountCents;
      continue;
    }
    const key = bucket(linked);
    ads.set(key, (ads.get(key) || 0) + c.amountCents);
  }
  const clients = new Map<
    string,
    { first: number; last: number; channels: Set<string>; net: number }
  >();
  for (const line of data.report.rows) {
    if (line.review) {
      missing++;
      continue;
    }
    if (line.receivedUsd <= line.refundedUsd) continue;
    const row = indexed.get(line.orderSource + '_' + line.orderId);
    const when = Date.parse(line.firstReceiptAt || '');
    if (!row?.x || !row.r.client || !Number.isFinite(when)) {
      missing++;
      continue;
    }
    if (!row.x.earned) continue;
    if (!row.r.revision) {
      missing++;
      continue;
    }
    const id = row.r.client;
    const c = clients.get(id) || {
      first: when,
      last: when,
      channels: new Set<string>(),
      net: 0,
    };
    if (when < c.first) {
      c.first = when;
      c.channels.clear();
    }
    if (when === c.first) c.channels.add(bucket(row));
    c.last = Math.max(c.last, when);
    // Marketing is counted separately in CAC.
    c.net +=
      row.x.net +
      row.expenses
        .filter(
          (e) =>
            e.category === 'marketing' &&
            ['approved', 'paid'].includes(e.state),
        )
        .reduce((sum, e) => sum + e.amountCents, 0);
    clients.set(id, c);
  }
  let repeat = 0,
    net = 0;
  const attribution = new Map<string, number>();
  for (const c of clients.values()) {
    if (c.last > c.first) repeat++;
    const key =
      c.channels.size === 1 ? [...c.channels][0] : 'Неоднозначная метка';
    attribution.set(key, (attribution.get(key) || 0) + 1);
    net += c.net;
  }
  const n = clients.size;
  return {
    missing,
    spend,
    unallocated,
    clients: n,
    repeat,
    cac: !missing && n ? spend / n : null,
    observedValue: !missing && n ? net / n : null,
    channels: [...new Set([...ads.keys(), ...attribution.keys()])]
      .sort()
      .map((name) => ({
        name,
        newClients: attribution.get(name) || 0,
        spend: ads.get(name) || 0,
      })),
  };
}
