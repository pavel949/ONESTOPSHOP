import { results, type Results } from './businessResults';
export const realEstate = (a: string) =>
  ['properties', 'stays', 'investmentProperties'].includes(a);
export function ownerStatement(
  data: Results,
  owner: string,
  asset: string,
  month: string,
  contractId = '',
) {
  const view = results(data, month, '');
  const contracts = data.contracts.filter(
    (c) =>
      realEstate(c.assetSource) &&
      c.ownerId === owner &&
      (!contractId || c.id === contractId) &&
      (!asset || c.assetSource + ':' + c.assetId === asset),
  );
  const chosen = new Set(contracts);
  const lines = view.lines.filter(
    (r) => r.contract && chosen.has(r.contract) && r.earned,
  );
  const costs = view.costs.filter((c) => c.contract && chosen.has(c.contract));
  const add = (s: number, n: number) => {
    if (!Number.isSafeInteger(s + n)) throw Error('overflow');
    return s + n;
  };
  const total = (amount: (r: (typeof lines)[number]) => number) =>
    lines.reduce((s, r) => add(s, Math.round(amount(r) * 100)), 0);
  return {
    lines,
    costs,
    paid: total((r) => r.paidOutUsd),
    due: total((r) => r.payoutBlocked ? 0 : r.payableUsd),
    blocked: total((r) => r.payoutBlocked ? r.payableUsd : 0),
    refunded: total((r) => r.source === 'offline' ? r.refundedUsd ?? 0 : 0),
    fee: total((r) => r.feeUsd),
    direct: total((r) => (r.source === 'direct' ? r.grossUsd : 0)),
    collected: total((r) => (r.source === 'offline' ? r.receivedUsd : 0)),
    expenses: costs.reduce((s, c) => add(s, c.amountCents), 0),
    paidExpenses: costs.reduce(
      (s, c) => add(s, c.state === 'paid' ? c.amountCents : 0),
      0,
    ),
    unmatched: view.costs.filter((c) => !c.contract).length,
    missing:
      view.lines.filter((r) => !r.contract || !r.earned).length +
      data.report.unassignedCount,
  };
}
export function statementCsv(s: ReturnType<typeof ownerStatement>) {
  const rows = [
    [
      'Тип',
      'Дата UTC',
      'Договор',
      'ID договора',
      'Контрагент',
      'ID владельца объявления',
      'Объект',
      'Источник',
      'ID',
      'Состояние',
      'Выплачено USD',
      'К выплате USD',
      'Комиссия USD',
      'Расход USD',
      'Приостановлено USD',
      'Возврат USD',
    ],
    ...s.lines.map((r) => [
      'Операция',
      r.date,
      r.contract!.reference,
      r.contract!.id,
      r.contract!.counterparty,
      r.contract!.ownerId,
      r.contract!.assetSource + ':' + r.contract!.assetId,
      r.orderSource,
      r.orderId,
      r.payoutBlocked ? 'blocked' : r.state,
      r.paidOutUsd.toFixed(2),
      (r.payoutBlocked ? 0 : r.payableUsd).toFixed(2),
      r.feeUsd.toFixed(2),
      '',
      (r.payoutBlocked ? r.payableUsd : 0).toFixed(2),
      r.source === 'offline' ? (r.refundedUsd ?? 0).toFixed(2) : '',
    ]),
    ...s.costs.map((c) => [
      'Расход',
      c.date,
      c.contract!.reference,
      c.contract!.id,
      c.contract!.counterparty,
      c.contract!.ownerId,
      c.contract!.assetSource + ':' + c.contract!.assetId,
      c.source,
      c.id,
      c.state,
      '',
      '',
      '',
      (c.amountCents / 100).toFixed(2),
      '',
      '',
    ]),
  ];
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? '')
                .replace(/^[\s]*[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(';'),
      )
      .join('\r\n')
  );
}
