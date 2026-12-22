import type { BusinessRow, BusinessReport } from '../../server/businessReport';
import { results, type Results } from './businessResults';

// Keep the owner view independent of the browser's clock and local time zone.
export function paymentFlags(row: BusinessRow, asOf: string) {
  const valid = !row.review;
  return {
    overdue:
      valid &&
      row.source === 'direct' &&
      row.dueUsd > 0 &&
      !!row.dueAt &&
      Date.parse(row.dueAt) < Date.parse(asOf),
    dispute: valid && (row.state === 'disputed' || !!row.disputed),
    refund:
      valid &&
      (row.refundedUsd > 0 ||
        row.state === 'refunded' ||
        row.state === 'reversed'),
    blocked: valid && !!row.payoutBlocked,
    review: row.review,
  };
}

export const paymentLabels = {
  overdue: 'Просрочка',
  dispute: 'Спор',
  refund: 'Возврат или сторно',
  blocked: 'Выплата приостановлена',
  review: 'Требуется сверка',
};
export type PaymentFilter = keyof typeof paymentLabels;

export function ownerLoadError(status: number) {
  const prefix = 'Не удалось подтвердить данные всех реестров. ';
  if (status === 401) return prefix + 'Войдите в аккаунт заново.';
  if (status === 403)
    return (
      prefix + 'Нет доступа. Отчёт доступен только собственнику платформы.'
    );
  if (status === 429)
    return prefix + 'Слишком много запросов. Повторите через минуту.';
  if (status === 413)
    return (
      prefix + 'Объём данных превышает лимит отчёта. Обратитесь в поддержку.'
    );
  return prefix + 'Проверьте подключение и повторите попытку.';
}

export function ownerState(
  data: Results | undefined,
  destination: string,
  error: string,
) {
  if (error) return 'error';
  if (!data || data.report.destination !== destination) return 'loading';
  if (
    !data.report.rows.length &&
    !data.orders?.length &&
    !data.costs.length &&
    !data.report.unassignedCount &&
    !data.report.agents?.shares.length &&
    !data.report.agents?.errors.length
  )
    return 'empty';
  return 'ready';
}

export function cashPeriodLabel(
  month: string,
  report: { recorded: boolean; version: number; ready: boolean },
  now = new Date(),
) {
  if (report.recorded)
    return 'Месяц сверен. Сохранена версия ' + report.version + '.';
  if (report.version > 0)
    return (
      'Сохранена сверка за месяц, версия ' +
      report.version +
      '. Для сравнения с текущими данными загрузите выписку.'
    );
  if (month >= now.toISOString().slice(0, 7))
    return 'Месяц ещё не завершён. До его окончания доступна только проверка.';
  return report.ready
    ? 'Можно зафиксировать сверку.'
    : 'Сверка за месяц пока не сохранена.';
}

function cents(n: number) {
  const c = Math.round(n * 100);
  if (!Number.isSafeInteger(c) || n < 0 || c / 100 !== n) throw Error('amount');
  return c;
}

// Reconcile by register and document ID. Identical raw IDs in different
// registers are legitimate. A duplicate within one register is not.
export function checkOwnerReport(report: BusinessReport, destination: string) {
  if (
    report.destination !== destination ||
    report.currency !== 'USD' ||
    !Number.isFinite(Date.parse(report.asOf))
  )
    throw Error('region');
  const ids = new Set<string>();
  const sums = {
    receivedUsd: 0,
    refundedUsd: 0,
    heldUsd: 0,
    feeUsd: 0,
    payableUsd: 0,
    paidOutUsd: 0,
  };
  let collected = 0,
    due = 0,
    overdue = 0,
    sale = 0,
    reversed = 0,
    net = 0,
    blocked = 0,
    review = 0;
  for (const r of report.rows) {
    const key = r.source + '/' + r.id;
    if (!r.id || ids.has(key)) throw Error('duplicate');
    ids.add(key);
    if (r.review) {
      review++;
      continue;
    }
    if (r.source === 'offline') {
      for (const k of Object.keys(sums) as (keyof typeof sums)[])
        sums[k] += cents(r[k]);
      if (r.payoutBlocked) blocked += cents(r.payableUsd);
    } else if (r.source === 'direct') {
      collected += cents(r.receivedUsd);
      due += cents(r.dueUsd);
      if (r.dueUsd > 0 && !Number.isFinite(Date.parse(r.dueAt ?? '')))
        throw Error('deadline');
      if (paymentFlags(r, report.asOf).overdue) overdue += cents(r.dueUsd);
    } else if (r.source === 'sale') {
      sale += cents(r.receivedUsd);
      reversed += cents(r.refundedUsd);
      net += cents(r.feeUsd);
    } else throw Error('source');
  }
  if (
    (Object.keys(sums) as (keyof typeof sums)[]).some(
      (k) => sums[k] !== cents(report.offline[k]),
    ) ||
    collected !== cents(report.direct.collectedUsd) ||
    due !== cents(report.direct.dueUsd) ||
    overdue !== cents(report.direct.overdueUsd) ||
    sale !== cents(report.sales.receivedUsd) ||
    reversed !== cents(report.sales.reversedUsd) ||
    net !== cents(report.sales.netUsd) ||
    review !== report.reviewCount
  )
    throw Error('totals');
  return {
    blocked: blocked / 100,
    available: (sums.payableUsd - blocked) / 100,
  };
}

// Firestore IDs are case-sensitive. A copied source/ID must never pull in
// another operation with the same prefix or a different register.
export function ownerBreakdown(
  view: ReturnType<typeof results>,
  asOf: string,
  find: string,
  flag: PaymentFilter | '',
) {
  const query = find.trim();
  const scoped =
    /^(offline|sale|direct|serviceTickets|bookings|directOrders|deals|cost)\//.test(
      query,
    );
  const match = (paths: string[], fields: (string | undefined)[]) =>
    scoped
      ? paths.includes(query)
      : fields.some((field) =>
          String(field ?? '')
            .toLowerCase()
            .includes(query.toLowerCase()),
        );
  const lines = view.lines.filter(
    (r) =>
      (!flag || paymentFlags(r, asOf)[flag]) &&
      match(
        [r.source + '/' + r.id, r.orderSource + '/' + r.orderId],
        [
          r.id,
          r.orderId,
          r.contract?.title,
          r.contract?.counterparty,
          r.contract?.reference,
          r.assetId,
          r.partnerId,
        ],
      ),
  );
  const costs = view.costs.filter((c) =>
    match(
      ['cost/' + c.id, 'cost/' + c.id.split('/')[0], c.source + '/' + c.refId],
      [
        c.id,
        c.refId,
        c.contract?.title,
        c.contract?.counterparty,
        c.contract?.reference,
      ],
    ),
  );
  return { lines, costs };
}

export async function loadOwnerSnapshot(
  destination: string,
  signal: AbortSignal,
  request: () => Promise<Response>,
  publish: (snapshot: Results) => void,
  fail: (message: string) => void,
) {
  let snapshot: Results;
  try {
    const response = await request();
    if (signal.aborted) return;
    if (!response.ok) return fail(ownerLoadError(response.status));
    snapshot = await response.json();
  } catch {
    if (!signal.aborted) fail(ownerLoadError(0));
    return;
  }
  if (signal.aborted) return;
  try {
    checkOwnerReport(snapshot.report, destination);
    for (const records of [snapshot.contracts, snapshot.costs]) {
      const ids = new Set<string>();
      for (const record of records) {
        if (!record.id || ids.has(record.id)) throw Error('duplicate');
        ids.add(record.id);
      }
    }
    results(snapshot, '', '');
  } catch {
    fail(
      'Не удалось подтвердить данные всех реестров. Регион, операции или суммы не совпадают. Обновите отчёт перед расчётами.',
    );
    return;
  }
  publish(snapshot);
}
