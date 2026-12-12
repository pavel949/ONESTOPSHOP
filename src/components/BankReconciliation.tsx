import React, { useMemo, useRef, useState } from 'react';
import type { DirectOrder } from '../domain/direct';
import { parseCredits, reconcileCredits, StatementError, statementLimit } from '../domain/bankReconciliation';
import { useLanguage } from '../i18n';

export default function BankReconciliation({ rows, month }: { rows: DirectOrder[]; month: string }) {
  const { t } = useLanguage();
  const [credits, setCredits] = useState<ReturnType<typeof parseCredits>>();
  const [line, setLine] = useState<number>();
  const [loading, setLoading] = useState(false);
  const [limit, setLimit] = useState(30);
  const request = useRef(0);
  const report = useMemo(() => {
    if (!credits) return;
    try {
      return reconcileCredits(rows, credits, month);
    } catch {
      return null;
    }
  }, [rows, credits, month]);

  function reset() {
    request.current++;
    setCredits(undefined);
    setLine(undefined);
    setLoading(false);
    setLimit(30);
  }
  async function read(file: File) {
    reset();
    const token = request.current;
    setLoading(true);
    try {
      if (file.size > statementLimit) throw new StatementError(0);
      const text = await file.text();
      if (request.current === token) setCredits(parseCredits(text));
    } catch (e) {
      if (request.current === token) setLine(e instanceof StatementError ? e.line : 0);
    } finally {
      if (request.current === token) setLoading(false);
    }
  }

  const labels = {
    duplicate: t('Повтор номера', 'Duplicate reference'),
    invalid: t('Проверить заказ', 'Review order'),
    missingBank: t('Нет в выписке', 'Missing from statement'),
    missingLedger: t('Нет в реестре', 'Missing from ledger'),
    amount: t('Разные суммы', 'Amount differs'),
    month: t('Разные месяцы', 'Month differs'),
    claim: t('Заявлено, требуется проверка', 'Claimed, needs review'),
    matched: t('Совпадение', 'Match'),
  };
  return (
    <details
      className="border rounded-lg p-3 space-y-3"
      onToggle={(e) => {
        if (!e.currentTarget.open) reset();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        {t('Сверка комиссий с банком', 'Reconcile commissions with bank')}
      </summary>
      <p>
        {t('Все поставщики. Период по UTC', 'All suppliers. UTC period')} ·{' '}
        {month || t('всё время', 'all time')}.{' '}
        {t(
          'Выберите поступления комиссий за этот период. Сверка только на устройстве, без записи в систему. Совпадение не подтверждает подлинность выписки.',
          'Select commission credits for this period. Local comparison only. No records are changed. A match does not authenticate the statement.',
        )}
      </p>
      <p>
        {t(
          'CSV до 2 МиБ и 10 000 строк. Только четыре поля. Пример',
          'CSV up to 2 MiB and 10,000 entries. Four fields only. Example',
        )}
      </p>
      <pre className="overflow-x-auto text-xs bg-slate-50 p-2">
        {'date,reference,amount,currency\n2026-01-31,P-101,125.50,USD'}
      </pre>
      <input
        type="file"
        accept=".csv,text/csv"
        className="max-w-full"
        aria-label={t('Выписка банка CSV', 'Bank statement CSV')}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void read(file);
        }}
      />
      <button type="button" className="underline p-2" onClick={reset}>
        {t('Очистить', 'Clear')}
      </button>
      {loading && <p role="status">{t('Читаем файл…', 'Reading file…')}</p>}
      {(line !== undefined || report === null) && (
        <p role="alert">
          {t(
            'Сверка не выполнена. Проверьте формат, размер и суммы USD.',
            'Reconciliation failed. Check format, size and USD amounts.',
          )}{' '}
          {line ? t('Строка ', 'Line ') + line : ''}
        </p>
      )}
      {report && (
        <>
          <p role="status">
            {t('Совпало', 'Matched')} · {report.matched} · {(report.matchedCents / 100).toFixed(2)} USD.{' '}
            {t('Расхождения', 'Differences')} · {report.differences.length}
          </p>
          {report.invalidOrders > 0 && (
            <p role="alert">
              {t('Заказы с ошибками во всём реестре', 'Invalid orders in full ledger')} ·{' '}
              {report.invalidOrders}
            </p>
          )}
          <ul className="space-y-2 break-words">
            {report.differences.slice(0, limit).map((d) => (
              <li key={d.reference} className="bg-amber-50 rounded p-2">
                <strong>
                  {labels[d.state]} · {d.reference}
                </strong>
                {d.bank.map((b) => (
                  <div key={b.line}>
                    {t('Банк, строка', 'Bank, line')} {b.line} · {b.date} · {(b.amount / 100).toFixed(2)} USD
                  </div>
                ))}
                {d.ledger.map((l, i) => (
                  <div key={i}>
                    {l.id} · {l.claim ? t('Заявка', 'Claim') : l.date} ·{' '}
                    {l.invalid ? '—' : (l.amount / 100).toFixed(2) + ' USD'}
                  </div>
                ))}
              </li>
            ))}
          </ul>
          {report.differences.length > limit && (
            <button className="underline" type="button" onClick={() => setLimit(limit + 30)}>
              {t('Показать ещё', 'Show more')}
            </button>
          )}
        </>
      )}
    </details>
  );
}
