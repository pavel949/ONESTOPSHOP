import React, { useState } from 'react';
import type { BusinessReport } from '../../server/businessReport';
import { authHeaders } from '../services/ledgerClient';
import { balanceInput } from '../domain/monthBooks86';
const usd = (x: number) =>
  (x / 100).toLocaleString('ru-RU', { style: 'currency', currency: 'USD' });
const field = 'p-2 rounded-xl border block w-full min-w-0';
export function AgentPayments87({
  report,
  refresh,
}: {
  report: BusinessReport;
  refresh: () => void;
  key?: string;
}) {
  const [group, choose] = useState(''),
    [keys, select] = useState<string[]>([]),
    [day, date] = useState(''),
    [reference, ref] = useState(''),
    [raw, amount] = useState(''),
    [busy, loading] = useState(false),
    [note, say] = useState(''),
    [token, preview] = useState(''),
    [attest, certify] = useState(false);
  const groups = new Map<string, string>();
  for (const r of report.agents?.shares ?? [])
    groups.set(
      r.kind + '/' + r.partner,
      (r.kind === 'agent' ? 'Агент ' : 'Туроператор ') + r.partner,
    );
  const rows =
    report.agents?.shares.filter((r) => r.kind + '/' + r.partner === group) ??
    [];
  const total = rows
    .filter((r) => keys.includes(r.key))
    .reduce((a, b) => a + b.amount, 0);
  function reset() {
    preview('');
    certify(false);
    say('');
  }
  async function submit() {
    if (busy) return;
    loading(true);
    say('');
    try {
      if (balanceInput(raw) !== total || !total)
        throw Error('Сумма перевода не совпадает с выбранными начислениями.');
      const response = await fetch('/api/owner/agent-payment', {
        method: 'POST',
        headers: {
          ...(await authHeaders()),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          destination: report.destination,
          keys,
          kind: rows[0].kind,
          partner: rows[0].partner,
          reference,
          day,
          amount: total,
          currency: 'USD',
          ...(token ? { attest, confirm: token } : {}),
        }),
      });
      if (!response.ok)
        throw Error(
          response.status === 409
            ? 'Проверьте закрытие месяца, повтор номера, права на начисления и сроки. Обновите отчёт.'
            : 'Не удалось зарегистрировать перевод. Проверьте дату, номер и доступ.',
        );
      const result = await response.json();
      if (result.recorded) {
        refresh();
        return;
      }
      preview(result.token);
    } catch (e) {
      reset();
      say((e as Error).message);
    } finally {
      loading(false);
    }
  }
  return (
    <details style={{overflowWrap:"anywhere",minWidth:0}} className="p-4 border rounded-2xl space-y-3 [overflow-wrap:anywhere]">
      <summary className="font-semibold cursor-pointer">
        Выплаты агентам и туроператорам
      </summary>
      <p>
        Условия задаются в карточке заказа. Отметьте до 50 заказов одного
        посредника, оплаченных одним переводом. Регистрация не отправляет
        деньги. Повторно вносить выплату в расходы не нужно.
      </p>
      {!!report.agents?.errors.length && (
        <p role="alert">
          Сверьте документы · {report.agents.errors.join(', ')}
        </p>
      )}
      {!groups.size ? (
        <p>Пока нет начислений. Проверьте канал, тариф и исполнение заказа.</p>
      ) : (
        <fieldset style={{minWidth:0,overflowWrap:"anywhere"}} disabled={busy} className="space-y-3 min-w-0">
          <label>
            Посредник
            <select
              className={field}
              value={group}
              onChange={(e) => {
                reset();
                choose(e.target.value);
                select([]);
                date('');
                ref('');
                amount('');
              }}
            >
              <option value="">Выберите посредника</option>
              {Array.from(groups, ([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          {rows.map((r) => (
            <label key={r.key} className="block border-b py-2">
              <input
                type="checkbox"
                checked={keys.includes(r.key)}
                disabled={
                  !!r.paid ||
                  r.blocked ||
                  (keys.length >= 50 && !keys.includes(r.key))
                }
                onChange={(e) => {
                  reset();
                  select(
                    e.target.checked
                      ? [...keys, r.key]
                      : keys.filter((k) => k !== r.key),
                  );
                }}
              />{' '}
              <span style={{overflowWrap:"anywhere",wordBreak:"break-all"}}>{r.key}</span> · {usd(r.amount)} ·{' '}
              {r.paid
                ? 'Оплачено ' + r.paid
                : r.blocked
                  ? 'Ожидаются расчёты с поставщиком'
                  : 'Срок ' + r.due + ' UTC'}
            </label>
          ))}
          {keys.length > 0 && (
            <>
              <p>
                Выбрано · {keys.length} · {usd(total)}
              </p>
              <label>
                Номер перевода из выписки
                <input
                  className={field}
                  value={reference}
                  maxLength={128}
                  onChange={(e) => {
                    reset();
                    ref(e.target.value);
                  }}
                />
              </label>
              <label>
                Дата списания по UTC
                <input
                  className={field}
                  type="date"
                  value={day}
                  onChange={(e) => {
                    reset();
                    date(e.target.value);
                  }}
                />
              </label>
              <label>
                Перечислено, USD
                <input
                  className={field}
                  inputMode="decimal"
                  value={raw}
                  onChange={(e) => {
                    reset();
                    amount(e.target.value);
                  }}
                />
              </label>
              {token && (
                <label className="block">
                  <input
                    type="checkbox"
                    checked={attest}
                    onChange={(e) => certify(e.target.checked)}
                  />{' '}
                  Проверил получателя и списание в выписке. В журнале расходов
                  этой выплаты нет. После подтверждения канал этих заказов
                  изменить нельзя.
                </label>
              )}
              <button
                className="p-3 rounded-xl bg-teal-900 text-white disabled:opacity-50"
                type="button"
                disabled={(!!token && !attest) || !day || !reference || !raw}
                onClick={() => void submit()}
              >
                {token ? 'Зарегистрировать выплату' : 'Проверить начисления'}
              </button>
            </>
          )}
        </fieldset>
      )}
      <p role="status">{busy ? 'Проверяем…' : note}</p>
    </details>
  );
}
