import { acquisition } from '../domain/acquisition86';
import { funnel, campaigns, phaseNames } from '../domain/funnel83';
import React, { useEffect, useState } from 'react';
import { authHeaders } from '../services/ledgerClient';
import type { Journey } from '../../server/journey';
import type { Results } from '../domain/businessResults';
import { channelResult } from '../domain/channelResult';
const labels: Record<string, string> = {
  bookings: 'Бронь',
  slotReservations: 'Резерв времени',
  serviceTickets: 'Услуга',
  directOrders: 'Прямой заказ',
  deals: 'Продажа',
  enquiries: 'Обращение',
  investmentInquiries: 'Заявка на покупку',
};
const types: Record<string, string> = {
  direct: 'Напрямую',
  agent: 'Агент',
  operator: 'Туроператор',
  other: 'Другой канал',
};
const money = (v: number) =>
  (v / 100).toLocaleString('ru-RU', { style: 'currency', currency: 'USD' });
const field = 'w-full min-w-0 border rounded-xl p-3 bg-white text-sm';
async function api(body: object) {
  const res = await fetch('/api/owner/journey', {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
export function JourneyDesk({ data }: { data: Results; key?: string }) {
  const destination = data.report.destination;
  const [phase, selectPhase] = useState('');
  const [tariffs, registry] = useState<Journey[]>([]);
  const [rows, set] = useState<Journey[]>([]),
    [q, search] = useState(''),
    [channel, filter] = useState(''),
    [selected, pick] = useState(''),
    [status, say] = useState('Загрузка…'),
    [refresh, reload] = useState(0);
  useEffect(() => {
    let live = true;
    api({ destination, action: 'tariffs' })
      .then((t) => {
        if (live) registry(t);
      })
      .catch(() => {
        if (live) registry([]);
      });
    api({ destination, action: 'list' })
      .then((list) => {
        if (live) {
          set(list);
          say(list.length ? '' : 'Записей пока нет');
        }
      })
      .catch(() => {
        if (live) say('Не удалось загрузить сделки. Обновите отчёт.');
      });
    return () => {
      live = false;
    };
  }, [destination, refresh]);
  const pipeline = React.useMemo(() => funnel(rows, data), [rows, data]);
  const stats = React.useMemo(
    () => acquisition(pipeline, data),
    [pipeline, data],
  );
  const marketing = React.useMemo(() => campaigns(pipeline), [pipeline]);
  const visible = pipeline
    .filter((v) => !phase || v.phase === phase)
    .map((v) => v.r)
    .filter(
      (r) =>
        (!channel || (r.kind || 'unknown') === channel) &&
        [
          r.client,
          r.name,
          r.title,
          r.id,
          r.partner,
          r.touch,
          r.supplier,
          r.lead,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    );
  const row = visible.find((x) => x.key === selected) || visible[0];
  return (
    <section
      style={{ overflowWrap: 'anywhere', minWidth: 0 }}
      className="bg-stone-50 p-4 rounded-2xl space-y-3 break-words"
    >
      <h3 className="text-lg font-semibold">От обращения до расчёта</h3>
      <p>
        Найдите клиента, заказ, кампанию или партнёра. Метка ссылки не
        подтверждает право на комиссию.
      </p>
      <div className="flex flex-wrap gap-2">
        {Object.entries({ '': 'Все', ...phaseNames }).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className="border p-2 rounded-xl aria-pressed:bg-teal-900 aria-pressed:text-white"
            aria-pressed={phase === k}
            onClick={() => selectPhase(k)}
          >
            {label} ·{' '}
            {k ? pipeline.filter((v) => v.phase === k).length : rows.length}
          </button>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer font-semibold py-2">
          Кампании за всё время
        </summary>
        <div className="rounded-xl bg-white p-3 space-y-2">
          <h4 className="font-semibold">Привлечение клиентов в регионе</h4>
          <p>
            Расходы на продвижение · {money(stats.spend)}. Из них без связи с
            кампанией или заказом · {money(stats.unallocated)}.
          </p>
          {stats.missing ? (
            <p role="status">
              Показатели клиентов недоступны. Требуют сверки документов ·{' '}
              {stats.missing}.
            </p>
          ) : (
            <>
              <p>
                Клиентов · {stats.clients}. Повторные поступления ·{' '}
                {stats.repeat}.
              </p>
              <p>
                Стоимость привлечения (CAC) ·{' '}
                {stats.cac === null ? '—' : money(stats.cac)}. Результат на
                клиента до рекламы ·{' '}
                {stats.observedValue === null
                  ? '—'
                  : money(stats.observedValue)}
                .
              </p>
              {stats.channels.map((c) => (
                <p key={c.name}>
                  {c.name === '- / -' ? 'Без метки' : c.name} · новых клиентов{' '}
                  {c.newClients} · расходы {money(c.spend)}
                </p>
              ))}
            </>
          )}
          <p>
            Учитываем первую подтверждённую выручку платформы по клиенту за всю
            историю региона. Одновременные поступления считаем одним событием.
            При прямом заказе учитываем дату поступления комиссии. В CAC входят
            согласованные и оплаченные рекламные расходы. Результат по
            завершённым сделкам показан за наблюдаемый период без прогноза
            будущих покупок.
          </p>
        </div>
        <p>
          Ниже показаны расходы, связанные с заказами. В одном канале клиент
          учитывается один раз, в разных каналах может повторяться.
        </p>
        {marketing.map(([k, t]) => (
          <article key={k} className="bg-white rounded-xl p-3 my-2">
            <b>{k === '- / -' ? 'Без метки' : k}</b>
            <p>
              Заказов с начислением · {t.orders} · клиентов с поступлением ·{' '}
              {t.clients.size}
            </p>
            <p>
              Продвижение · {money(t.spend)} · на клиента ·{' '}
              {t.clients.size && t.spend
                ? money(t.spend / t.clients.size)
                : '—'}
            </p>
            <p>
              {t.missing
                ? 'Требуют сверки · ' + t.missing
                : 'Результат после расходов · ' +
                  money(t.beforeAds - t.spend) +
                  ' · ROMI ' +
                  (t.spend
                    ? (((t.beforeAds - t.spend) * 100) / t.spend).toFixed(1) +
                      '%'
                    : '—')}
            </p>
          </article>
        ))}
      </details>
      <div className="grid sm:grid-cols-2 gap-2">
        <input
          type="search"
          className={field}
          aria-label="Поиск сделки"
          placeholder="Имя, ID, кампания или код"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <select
          style={{ maxWidth: '100%' }}
          className={field}
          aria-label="Канал продаж"
          value={channel}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">Все каналы</option>
          <option value="unknown">Не определён</option>
          {Object.entries(types).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <p role="status">{status || 'Найдено записей · ' + visible.length}</p>
      {row && (
        <>
          <select
            style={{ maxWidth: '100%' }}
            className={field}
            aria-label="Выберите запись"
            value={row.key}
            onChange={(e) => pick(e.target.value)}
          >
            {visible.map((r) => (
              <option key={r.key} value={r.key}>
                {r.date.slice(0, 10)} · {labels[r.source]} · {r.title} · {r.id}
              </option>
            ))}
          </select>
          <Editor
            key={row.key + '-' + row.revision}
            row={row}
            data={data}
            rows={rows}
            tariffs={tariffs}
            pick={(k) => {
              selectPhase('');
              filter('');
              search('');
              pick(k);
            }}
            saved={() => reload((x) => x + 1)}
          />
        </>
      )}
    </section>
  );
}
function Editor({
  row: r,
  data,
  rows,
  tariffs,
  pick,
  saved,
}: {
  key?: string;
  row: Journey;
  data: Results;
  rows: Journey[];
  tariffs: Journey[];
  pick: (k: string) => void;
  saved: () => void;
}) {
  const [kind, type] = useState(r.kind),
    [basis, change] = useState(r.basis),
    [lead, link] = useState(r.lead),
    [busy, lock] = useState(false),
    [message, say] = useState('');
  const isLead = ['enquiries', 'investmentInquiries'].includes(r.source);
  const candidates = rows.filter(
    (x) =>
      ['enquiries', 'investmentInquiries'].includes(x.source) &&
      x.client &&
      x.client === r.client,
  );
  const leadRow = candidates.find((x) => x.key === lead);
  const [template, setTemplate] = useState(r);
  const related = candidates.filter((x) => r.touch && x.touch === r.touch);
  const f = channelResult(r, data);
  const linked = rows.filter((x) => x.lead === r.key);
  const touch = (leadRow?.touch || r.touch).split(':');
  return (
    <form
      className="space-y-3 [overflow-wrap:anywhere]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        lock(true);
        say('');
        const form = new FormData(e.currentTarget);
        try {
          await api({
            action: 'save',
            publishTariff: form.has('publish'),
            expectedTariff:
              tariffs.find((t) => t.partner === form.get('partner'))
                ?.revision || 0,
            ...(template.key?.startsWith('tariff:') &&
            template.partner === form.get('partner') &&
            template.basis === basis &&
            template.kind === kind &&
            template.days === Number(form.get('days')) &&
            template.amount === Math.round(Number(form.get('amount')) * 100)
              ? { tariffRevision: template.revision }
              : {}),
            source: r.source,
            id: r.id,
            destination: data.report.destination,
            revision: r.revision,
            lead,
            kind,
            partner: form.get('partner') || '',
            basis,
            amount:
              basis === 'none'
                ? 0
                : Math.round(Number(form.get('amount')) * 100),
            days: Number(form.get('days')),
          });
          saved();
          say('Условия сохранены');
        } catch (e) {
          say(
            String(e).includes('409')
              ? 'Запись изменилась. Обновите отчёт.'
              : 'Проверьте данные и связь с клиентом. Изменения не сохранены.',
          );
        } finally {
          lock(false);
        }
      }}
    >
      <div className="bg-white rounded-xl p-3 space-y-2">
        <p>
          Клиент · {r.name} {r.client}
        </p>
        <p>
          Источник / кампания / код ·{' '}
          {touch.slice(0, 3).join(' / ') || 'нет данных'}
        </p>
        {touch[3] && <p>Переход · {touch[3]}</p>}
        <p>
          {labels[r.source]} · {r.id} · {r.stage}
        </p>
        <p>Поставщик · {r.supplier || 'не указан'}</p>
        <p>Исполнители · {r.jobs.join(', ') || 'заданий нет'}</p>
        {linked.map((x) => (
          <button
            key={x.key}
            type="button"
            className="underline block"
            onClick={() => pick(x.key)}
          >
            Открыть заказ {x.id}
          </button>
        ))}
      </div>
      {!isLead && (
        <label className="block">
          Заявка этого клиента
          <select
            style={{ maxWidth: '100%' }}
            className={field}
            value={lead}
            onChange={(e) => {
              link(e.target.value);
              if (template.key !== r.key) {
                setTemplate(r);
                type(r.kind);
                change(r.basis);
              }
            }}
          >
            <option value="">Без привязки</option>
            {candidates.map((x) => (
              <option key={x.key} value={x.key}>
                {x.date.slice(0, 10)} · {x.title} · {x.id}
              </option>
            ))}
          </select>
        </label>
      )}
      {!isLead && !lead && related.length === 1 && (
        <button
          type="button"
          className="underline text-teal-900"
          onClick={() => link(related[0].key)}
        >
          Выбрать заявку с того же перехода · {related[0].id}
        </button>
      )}
      {leadRow && leadRow.revision > 0 && (
        <button
          type="button"
          className="block underline text-teal-900"
          onClick={() => {
            type(leadRow.kind);
            change(leadRow.basis);
            setTemplate(leadRow);
          }}
        >
          Скопировать условия заявки · {types[leadRow.kind]} {leadRow.partner}
        </button>
      )}
      {r.scheduled && <p>Забронировано на {r.scheduled}</p>}
      {r.slotOrder && (
        <button
          type="button"
          className="underline"
          onClick={() => pick(r.slotOrder)}
        >
          Открыть связанный заказ
        </button>
      )}
      {tariffs.length > 0 && (
        <label className="block">
          Применить тариф партнёра
          <select
            style={{ maxWidth: '100%' }}
            className={field}
            value=""
            onChange={(e) => {
              const t = tariffs.find((v) => v.partner === e.target.value);
              if (t) {
                type(t.kind);
                change(t.basis);
                setTemplate({ ...t, key: 'tariff:' + t.partner });
              }
            }}
          >
            <option value="">Выберите при необходимости</option>
            {tariffs.map((t) => (
              <option key={t.partner} value={t.partner}>
                {t.partner} · {types[t.kind]} · версия {t.revision}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind && kind !== 'direct' && (
        <label className="block">
          <input type="checkbox" name="publish" /> Сохранить как новый тариф
          партнёра для следующих заказов
        </label>
      )}
      <div key={template.key} className="grid sm:grid-cols-2 gap-3">
        <label>
          Кто привёл клиента
          <select
            style={{ maxWidth: '100%' }}
            className={field}
            required
            value={kind}
            onChange={(e) => {
              type(e.target.value);
              if (e.target.value === 'direct') change('none');
            }}
          >
            <option value="">Выберите канал</option>
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {kind && kind !== 'direct' && (
          <>
            <label>
              Код партнёра по договору
              <input
                className={field}
                name="partner"
                required
                pattern="[A-Za-z0-9_\-]{1,128}"
                defaultValue={template.partner}
              />
            </label>
            <label>
              Вознаграждение
              <select
                style={{ maxWidth: '100%' }}
                className={field}
                aria-label="Вознаграждение"
                value={basis}
                onChange={(e) => change(e.target.value)}
              >
                <option value="none">Без комиссии</option>
                <option value="fee">% от комиссии платформы</option>
                <option value="gross">% от суммы сделки</option>
                <option value="flat">Фиксированная сумма USD</option>
              </select>
            </label>
            {basis !== 'none' && (
              <label>
                {basis === 'flat' ? 'Сумма USD' : 'Ставка, %'}
                <input
                  key={basis}
                  className={field}
                  required
                  name="amount"
                  type="number"
                  min=".01"
                  max={basis === 'flat' ? 1000000 : 100}
                  step=".01"
                  defaultValue={
                    basis === template.basis ? template.amount / 100 : ''
                  }
                />
              </label>
            )}
          </>
        )}
        <label>
          Срок расчёта, дней
          <input
            className={field}
            required
            type="number"
            name="days"
            min="0"
            max="365"
            defaultValue={template.days}
          />
        </label>
      </div>
      <button className="rounded-xl p-3 bg-teal-900 text-white" disabled={busy}>
        Сохранить условия
      </button>
      <p role="status">
        {message ||
          (r.revision
            ? 'Сохранена версия ' + r.revision
            : 'Условия ещё не подтверждены')}
      </p>
      {isLead ? (
        <p>Условия заявки не переносятся на заказ без подтверждения.</p>
      ) : !f ? (
        <p>Нет однозначной финансовой записи. Поступление не подтверждено.</p>
      ) : (
        <div className="bg-white rounded-xl p-3 space-y-1">
          <p>
            {r.source === 'directOrders'
              ? 'Получено комиссии от поставщика'
              : 'Поступило за вычетом возвратов'}{' '}
            · {money(f.received)}
          </p>
          <p>Долг по прямой комиссии · {money(f.due)}</p>
          <p>
            Начислено платформе · {money(f.fee)} · расходы {money(f.costs)}
          </p>
          {r.revision > 0 && f.earned ? (
            <>
              <p>Расчётное вознаграждение посредника · {money(f.share)}</p>
              <b>Остаток комиссии после расходов · {money(f.net)}</b>
            </>
          ) : (
            <p>Для расчёта нужны начисление и подтверждённые условия.</p>
          )}
          <p className="text-xs">
            По сохранённым условиям. Выплата не создаётся. Не включайте
            вознаграждение посредника повторно в расходы. Общий отчёт эту оценку
            не вычитает.
          </p>
        </div>
      )}
    </form>
  );
}
