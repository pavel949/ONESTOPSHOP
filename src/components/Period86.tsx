import { cashPeriodLabel } from '../domain/ownerFinance123';
import React from 'react';
import type { cashCheck } from '../../server/cashCheck';
type Report = Awaited<ReturnType<typeof cashCheck>>;
const usd = (n: number) =>
  (n / 100).toLocaleString('ru-RU', { style: 'currency', currency: 'USD' });
export function Period86({ report, month }: { report: Report; month: string }) {
  const { summary: s, partners, rows, holds } = report.period;
  function download() {
    const text = [
      [
        'Документ',
        'Контрагент',
        'Начислено USD',
        'Расход USD',
        'Поток USD',
        'Удержано USD',
        'Выплатить USD',
        'Получить USD',
        'Ожидает оплаты USD',
      ],
      ...rows.map((r) => [
        r.id,
        r.partner,
        ...[
          r.income,
          r.expense,
          r.cash,
          r.held,
          r.payable,
          r.due,
          r.unpaid,
        ].map((x) => (x / 100).toFixed(2)),
      ]),
    ]
      .map((r, i) =>
        r
          .map(
            (x, j) =>
              '"' +
              ((i && j < 2 && /^[=+@-]/.test(x) ? "'" : '') + x).replaceAll(
                '"',
                '""',
              ) +
              '"',
          )
          .join(';'),
      )
      .join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }),
    );
    link.download = 'period-' + month + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">Управленческий отчёт за {month}</h3>
      <p role="status">{cashPeriodLabel(month, report)}</p>
      {!rows.length && <p>За этот месяц нет движений и открытых остатков.</p>}
      <p>
        Начисленные комиссии · {usd(s.income)}. Согласованные расходы ·{' '}
        {usd(s.expense)}. Разница · {usd(s.margin)}.
      </p>
      <p>
        На конец месяца удержано · {usd(s.held)}. К выплате поставщикам ·{' '}
        {usd(s.payable)}. К получению · {usd(s.due)}. Неоплаченные расходы ·{' '}
        {usd(s.unpaid)}.
      </p>
      <p>
        Сторно и корректировки учитываются в месяце возврата по UTC. Расчёт
        ограничен книгами платформы в USD. Вознаграждения агентов и
        туроператоров учитываются отдельно от журнала расходов. Не дублируйте их
        в расходах.
      </p>
      <button
        type="button"
        onClick={download}
        className="rounded-xl border p-3"
      >
        Скачать расшифровку CSV · {rows.length}
      </button>
      <details>
        <summary>Документы месяца · {rows.length}</summary>
        {rows.map((r) => (
          <p key={r.id} className="border-b py-2">
            {r.id} · {r.partner || 'Без контрагента'} · Начислено{' '}
            {usd(r.income)} · Расход {usd(r.expense)} · Изменение остатка{' '}
            {usd(r.cash)} · К выплате {usd(r.payable)} · К получению{' '}
            {usd(r.due)}
          </p>
        ))}
      </details>
      <details>
        <summary>По контрагентам · {partners.length}</summary>
        {partners.map((p) => (
          <p key={p.id} className="border-b py-2">
            {p.id || 'Без контрагента'} · Выплатить {usd(p.payable)} · Получить{' '}
            {usd(p.due)} · Не оплачено расходов {usd(p.unpaid)} · Изменение
            остатка {usd(p.cash)}
          </p>
        ))}
      </details>
      {holds.length > 0 && (
        <p role="alert">
          Проверьте споры, сроки и документы · {holds.join(', ')}
        </p>
      )}
      {report.previous?.summary && (
        <p>
          Последняя версия · изменение остатка{' '}
          {usd(report.previous.summary.cash)}, разница начислений и расходов{' '}
          {usd(report.previous.summary.margin)}.
        </p>
      )}
      {report.prior !== undefined && (
        <p>На конец предыдущего месяца · {usd(report.prior)}</p>
      )}
      {report.next !== undefined && (
        <p>На начало следующего месяца · {usd(report.next)}</p>
      )}
      {report.balance && !report.balance.valid && (
        <p role="alert">
          Остатки не сходятся с движениями или соседними месяцами.
        </p>
      )}
      {report.balance && report.expenseOpen && (
        <p>Сначала закройте месяц расходов.</p>
      )}
      {report.needsBalance && (
        <p>Укажите оба остатка для проверки сохранённого отчёта.</p>
      )}
    </div>
  );
}
