import React, { useState } from 'react';
import {
  active,
  totals,
  type Opportunity,
  type Pipeline,
} from '../domain/crm106';

export default function CrmReport({
  items,
  team,
  p,
}: {
  items: Opportunity[];
  team: Record<string, string>;
  p: Pipeline;
}) {
  const [key, select] = useState('source');
  const groups = new Map<string, Opportunity[]>();
  for (const d of items) {
    if (key === 'reason' && d.stage !== 'lost') continue;
    const name =
      (key === 'source'
        ? d.source.trim()
        : key === 'reason'
          ? d.reason.trim()
          : d.assigned) || '';
    const list = groups.get(name) ?? [];
    list.push(d);
    groups.set(name, list);
  }
  return (
    <details className="rounded-2xl border border-line p-4">
      <summary className="cursor-pointer font-semibold">
        Отчёт по выбранным сделкам
      </summary>
      <label className="block my-3">
        Группировка
        <select
          className="min-h-11 block rounded-xl border border-line p-2 w-full"
          value={key}
          onChange={(e) => select(e.target.value)}
        >
          <option value="source">Канал или партнёр</option>
          <option value="assigned">Ответственный</option>
          <option value="reason">Причины отказов</option>
        </select>
      </label>
      <p className="text-muted">
        Конверсия — доля выигранных среди завершённых. Прогноз рассчитан по
        открытым сделкам.
      </p>
      {!groups.size && <p>Нет данных для отчёта.</p>}
      {[...groups]
        .sort(([, a], [, b]) => b.length - a.length)
        .map(([name, rows]) => {
          const won = rows.filter((x) => x.stage === 'won').length,
            closed = rows.filter((x) => !active(x.stage)).length;
          return (
            <div key={name} className="mt-3 pt-3 border-t border-line">
              <strong>
                {(key === 'assigned' ? team[name] || name : name) ||
                  'Не указано'}{' '}
                · {rows.length}
              </strong>
              {key !== 'reason' && (
                <>
                  <p>
                    В работе {rows.length - closed} · Выиграно {won} · Отказы{' '}
                    {closed - won} · Конверсия{' '}
                    {closed ? Math.round((won * 100) / closed) + '%' : '—'}
                  </p>
                  {['THB', 'USD'].map((c) => {
                    const { forecast } = totals(rows, p, c);
                    return forecast ? (
                      <p key={c}>
                        Прогноз · {(forecast / 100).toLocaleString('ru-RU')} {c}
                      </p>
                    ) : null;
                  })}
                </>
              )}
            </div>
          );
        })}
    </details>
  );
}
