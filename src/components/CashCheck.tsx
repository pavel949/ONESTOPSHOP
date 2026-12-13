import React, { useState } from 'react';
import type { cashCheck } from '../../server/cashCheck';
import { parseStatement, type StatementLine } from '../domain/statement84';
import { authHeaders } from '../services/ledgerClient';

type Summary = Awaited<ReturnType<typeof cashCheck>>;
import { balanceInput } from '../domain/monthBooks86';
import { Period86 } from './Period86';
const money = (v: number) =>
  (v / 100).toLocaleString('ru-RU', { style: 'currency', currency: 'USD' });
const names: Record<string, string> = {
  receipt: 'От клиентов',
  refund: 'Возвраты клиентам',
  recovery: 'Возмещение поставщиком',
  payout: 'Выплаты поставщикам',
  sale: 'Комиссии за продажу',
  reversal: 'Сторно комиссий',
  collection: 'Комиссии от поставщиков',
  agent: 'Выплаты агентам и туроператорам',
  cost: 'Оплаченные расходы',
  duplicate: 'Повтор номера',
  missingLedger: 'Нет документа в системе',
  missingStatement: 'Нет строки в выписке',
  date: 'Даты расходятся',
  amount: 'Сумма или знак не совпадают',
};
export function CashCheck({
  destination,
}: {
  destination: string;
  key?: string;
}) {
  const [month, setMonth] = useState(''),
    [busy, setBusy] = useState(false),
    [error, say] = useState(''),
    [report, set] = useState<Summary>(),
    [statement, save] = useState<StatementLine[]>([]);
  const [opening, start] = useState(''),
    [closing, end] = useState(''),
    [reason, explain] = useState('');
  function clear() {
    set(undefined);
    say('');
    save([]);
    explain('');
  }
  async function check(file?: File, preview = false) {
    if (busy) return;
    setBusy(true);
    say('');
    try {
      let lines = statement;
      if (preview) {
        clear();
        lines = [];
      }
      if (file) {
        set(undefined);
        save([]);
        if (file.size > 1000000) throw Error('Файл больше 1 МБ.');
        lines = await parseStatement(await file.text(), month);
        save(lines);
      } else if (!preview && !report?.ready) return;
      const res = await fetch('/api/owner/cash-check', {
        method: 'POST',
        headers: {
          ...(await authHeaders()),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          destination,
          month,
          statement: lines,
          ...(opening || closing
            ? {
                balances: {
                  opening: balanceInput(opening),
                  closing: balanceInput(closing),
                },
              }
            : {}),
          ...(!file && !preview
            ? { confirm: report?.digest, revision: report?.version, reason }
            : {}),
        }),
      });
      if (!res.ok)
        throw Error(
          res.status === 403
            ? 'Нет доступа к сверке. Обновите отчёт собственника.'
            : res.status === 401
              ? 'Сеанс завершён. Войдите в аккаунт заново.'
              : res.status === 409
                ? 'Состав операций изменился. Повторите сверку.'
                : 'Не удалось проверить все документы. Проверьте доступ и журнал расходов.',
        );
      set(await res.json());
    } catch (e) {
      set(undefined);
      say((e as Error).message || 'Проверка не завершена.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-2xl border p-4 space-y-3 [overflow-wrap:anywhere]">
      <summary className="text-lg font-semibold cursor-pointer">
        Сверка с выпиской и кассой
      </summary>
      <p>
        Подготовьте единый CSV по региону за месяц в USD. Объедините банк и
        кассу без внутренних переводов. Не включайте деньги, которые клиент
        платит поставщику напрямую.
      </p>
      <p>
        Только четыре поля. Дата документа по UTC, расход со знаком минус. Один
        платёж по нескольким счетам укажите одной строкой.
      </p>
      <code className="block whitespace-pre-wrap bg-stone-50 rounded-xl p-3">
        reference,date,currency,amount{'\n'}DEMO-101,2026-01-15,USD,190.00{'\n'}
        DEMO-102,2026-01-16,USD,-20.00
      </code>
      <p>
        До 3 000 строк. Сервер получает даты, суммы и хеши номеров. Сверка не
        подтверждает подлинность выписки и не переводит деньги.
      </p>
      <fieldset disabled={busy} className="flex flex-wrap gap-3 min-w-0">
        <label>
          Месяц сверки{' '}
          <input
            className="p-2 border rounded-xl"
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              start('');
              end('');
              explain('');
              set(undefined);
              save([]);
              say('');
            }}
          />
        </label>
        <p className="w-full">
          Для сверки остатков укажите обе суммы из выписки до загрузки файла.
          После сохранения исправления возможны только новой версией с
          объяснением.
        </p>
        <label>
          На начало, USD{' '}
          <input
            className="border p-2 rounded-xl w-32"
            inputMode="decimal"
            value={opening}
            onChange={(e) => {
              clear();
              start(e.target.value);
            }}
          />
        </label>
        <label>
          На конец, USD{' '}
          <input
            className="border p-2 rounded-xl w-32"
            inputMode="decimal"
            value={closing}
            onChange={(e) => {
              clear();
              end(e.target.value);
            }}
          />
        </label>
        <button
          type="button"
          disabled={!month}
          className="border rounded-xl p-2"
          onClick={() => void check(undefined, true)}
        >
          Отчёт без выписки
        </button>
        <label className="min-w-0">
          Выписка{' '}
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={!month}
            className="max-w-full block"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void check(f);
            }}
          />
        </label>
      </fieldset>
      <p role="status">{busy ? 'Проверяем операции…' : error}</p>
      {report && !busy && (
        <>
          {(report.unassigned > 0 || report.review.length > 0) && (
            <p>
              Сначала проверьте документы всех периодов. Без региона ·{' '}
              {report.unassigned}. Ошибки · {report.review.join(', ') || '—'}
            </p>
          )}
          <Period86 report={report} month={month} />
          {statement.length > 0 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.entries(report.categories).map(([k, v]) => (
                  <div key={k} className="p-3 bg-stone-50 rounded-xl">
                    {names[k]} · {money(Number(v))}
                  </div>
                ))}
              </div>
              <p>
                Изменение остатка по документам · {money(report.net)}. По
                выписке · {money(report.statementNet)}.
              </p>
              <p>
                Совпало · {report.matched}. Расхождений ·{' '}
                {report.differences.length}.
              </p>
              {report.differences.map((d) => (
                <div className="p-3 bg-amber-50 rounded-xl" key={d.ref}>
                  {names[d.issue]} · {d.ref}
                  <p>
                    Строки CSV · {d.lines.join(', ') || '—'} · {money(d.actual)}
                  </p>
                  <p>
                    Документы · {d.documents.join(', ') || '—'} ·{' '}
                    {money(d.expected)}
                  </p>
                </div>
              ))}
              {report.recorded ? (
                <b>Сверка сохранена · версия {report.version}</b>
              ) : (
                <>
                  {report.version > 0 && (
                    <p>
                      Есть предыдущая сверка. Текущая проверка её не
                      подтверждает.
                    </p>
                  )}
                  {report.ready ? (
                    <>
                      {report.version > 0 && (
                        <label>
                          Причина корректировки{' '}
                          <input
                            className="border p-2 rounded-xl max-w-full"
                            maxLength={250}
                            value={reason}
                            onChange={(e) => explain(e.target.value)}
                          />
                        </label>
                      )}
                      <button
                        disabled={
                          report.version > 0 && reason.trim().length < 5
                        }
                        type="button"
                        className="rounded-xl bg-teal-900 text-white p-3"
                        onClick={() => void check()}
                      >
                        Зафиксировать сверку за {month}
                      </button>
                    </>
                  ) : (
                    <p>
                      Для фиксации нужен завершённый месяц с операциями и без
                      расхождений.
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </details>
  );
}
