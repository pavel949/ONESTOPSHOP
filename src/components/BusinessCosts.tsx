import { askConfirm } from './ConfirmDialog';
import React, { useEffect, useState } from 'react';
import { authHeaders } from '../services/ledgerClient';
import type { Cost } from '../../server/businessCosts';
export const groups: Record<Cost['category'], string> = {
  cleaning: 'Уборка',
  maintenance: 'Ремонт и обслуживание',
  utilities: 'Коммунальные услуги',
  marketing: 'Продвижение',
  payroll: 'Оплата труда',
  supplies: 'Расходные материалы',
  transport: 'Транспорт',
  insurance: 'Страхование',
  tax: 'Налоги',
  other: 'Другое',
};
const sources: Record<Cost['source'], string> = {
  general: 'Общие расходы',
  stays: 'Объявление об аренде',
  properties: 'Недвижимость',
  investmentProperties: 'Объявление о продаже',
  charters: 'Прокат и яхты',
  catalogOfferings: 'Предложение каталога',
  serviceProviders: 'Поставщик услуг',
  bookings: 'Бронирование',
  serviceTickets: 'Заказ услуги',
  directOrders: 'Прямой заказ',
};
const states = {
  submitted: 'На согласовании',
  approved: 'К оплате',
  paid: 'Оплачено',
  void: 'Отменено',
};
const field = 'block w-full min-w-0 rounded-ctl border p-2 bg-white min-h-11';
const button = 'rounded-ctl bg-brand p-3 text-white disabled:opacity-50';
const options = (map: Record<string, string>) =>
  Object.entries(map).map(([key, label]) => (
    <option key={key} value={key}>
      {label}
    </option>
  ));
export default function BusinessCosts({
  destination,
  onChange,
  accountant = false,
}: {
  destination: string;
  onChange: () => void;
  accountant?: boolean;
}) {
  return (
    <Journal
      accountant={accountant}
      key={destination}
      destination={destination}
      onChange={onChange}
    />
  );
}
function Journal({
  destination,
  onChange,
  accountant = false,
}: {
  destination: string;
  onChange: () => void;
  accountant?: boolean;
  key?: string;
}) {
  const [agreements, load] = useState<
    {
      id: string;
      title: string;
      reference: string;
      revision: number;
      start: string;
      end: string;
    }[]
  >([]);
  const [parts, split] = useState<
    { contractId: string; revision: number; usd: string }[]
  >([]);
  const [rows, setRows] = useState<Cost[]>([]),
    [state, filter] = useState(''),
    [query, find] = useState(''),
    [category, group] = useState(''),
    [scope, choose] = useState('general'),
    [busy, setBusy] = useState(false),
    [message, say] = useState(''),
    [page, limit] = useState(25);
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  const [closed, periods] = useState<string[]>([]),
    [month, chooseMonth] = useState(''),
    [canClose, permit] = useState(false);
  const selected = month ? rows.filter((c) => c.date.startsWith(month)) : [];
  const amountCents = selected.reduce(
    (sum, c) => sum + (c.state === 'paid' ? c.amountCents : 0),
    0,
  );
  const shown = rows.filter(
    (c) =>
      (!state || state === c.state) &&
      (!category || category === c.category) &&
      [c.id, c.receipt, c.memo, c.refId, c.paymentRef]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  async function run(body?: Record<string, unknown>, reset?: () => void) {
    if (busy) return;
    setBusy(true);
    say('');
    const url =
      '/api/admin/business-costs?destination=' +
      encodeURIComponent(destination);
    try {
      const headers = {
        ...(await authHeaders()),
        'Content-Type': 'application/json',
      };
      if (body) {
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({ ...body, destinationId: destination }),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok)
          throw Error(
            (await res.json().catch(() => null))?.error ||
              'Операция не подтверждена. Проверьте доступ.',
          );
        reset?.();
        onChange();
      }
      const result = await fetch(url, {
        headers,
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      });
      if (!result.ok)
        throw Error(
          'Обновить журнал не удалось. Проверьте соединение и доступ.',
        );
      const resultData = await result.json();
      setRows(resultData.rows);
      load(resultData.agreements ?? []);
      periods(resultData.closed || []);
      permit(!!resultData.canClose);
      if (body) say('Изменения сохранены.');
    } catch (e) {
      say(
        e instanceof Error && e.message.match(/[А-Яа-я]/)
          ? e.message
          : 'Проверьте состояние журнала перед повторной отправкой.',
      );
      setRows([]);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  return (
    <section className="min-w-0 space-y-3 text-sm">
      <h3 className="text-lg font-semibold">Расходы платформы</h3>
      <p>
        Владелец платформы может сам внести расход, согласовать его и отметить
        оплату. Сотрудник не согласует свой расход и не подтверждает оплату,
        которую согласовал. Здесь учитываются расходы
        за счёт платформы в долларах США. Выплаты собственникам, возвраты
        клиентам и транзитные платежи учитывайте в соответствующих реестрах.
        Денежных переводов на этой странице нет.
      </p>
      {closed.length > 0 && (
        <p>Закрытые месяцы расходов · {closed.join(', ')}</p>
      )}
      {canClose && (
        <details className="p-3 border rounded-card">
          <summary>Закрыть месяц расходов</summary>
          <p>
            По дате документа в UTC. После закрытия нельзя добавить расходы за
            этот месяц. Доходы и выплаты партнёрам учитываются отдельно.
          </p>
          <input
            aria-label="Месяц расходов"
            type="month"
            value={month}
            onChange={(e) => chooseMonth(e.target.value)}
          />
          <p>
            Документов · {selected.length} · оплачено{' '}
            {(amountCents / 100).toFixed(2)} USD
          </p>
          <button
            className="p-3 underline"
            disabled={
              busy ||
              !selected.length ||
              closed.includes(month) ||
              month >= new Date().toISOString().slice(0, 7) ||
              selected.some((c) => !['paid', 'void'].includes(c.state))
            }
            onClick={async () => {
              if (
                (await askConfirm(
                  'Закрыть расходы за ' + month + ' без возможности изменения?',
                ))
              )
                void run({
                  action: 'close',
                  month,
                  amountCents,
                  count: selected.length,
                });
            }}
          >
            Закрыть расходы за месяц
          </button>
        </details>
      )}
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        <details className="p-3 border rounded-card">
          <summary className="font-semibold cursor-pointer">
            Добавить расход
          </summary>
          <form
            className="grid gap-3 mt-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              void run(
                {
                  action: 'submit',
                  refId: '',
                  ...(scope === 'general' && parts.length
                    ? { allocations: parts }
                    : {}),
                  ...Object.fromEntries(new FormData(form)),
                },
                () => {
                  form.reset();
                  split([]);
                  choose('general');
                },
              );
            }}
          >
            <label>
              Категория
              <select className={field} name="category">
                {options(groups)}
              </select>
            </label>
            <label>
              Дата расхода
              <input
                className={field}
                type="date"
                name="date"
                required
                max={today}
                defaultValue={today}
              />
            </label>
            <label>
              Сумма в USD
              <input
                name="amountUsd"
                inputMode="decimal"
                required
                className={field}
                placeholder="120.50"
              />
            </label>
            <label>
              Номер документа с кодом поставщика
              <input
                className={field}
                name="receipt"
                required
                minLength={4}
                maxLength={128}
                placeholder="HKT-2026-708"
              />
            </label>
            <label>
              Привязка
              <select
                className={field}
                name="source"
                value={scope}
                onChange={(e) => {
                  choose(e.target.value);
                  split([]);
                }}
              >
                {options(sources)}
              </select>
            </label>
            {scope === 'general' && agreements.length >= 2 && (
              <div className="sm:col-span-2 space-y-2">
                <label>
                  <input
                    type="checkbox"
                    checked={!!parts.length}
                    onChange={(e) =>
                      split(
                        e.target.checked
                          ? Array.from({ length: 2 }, () => ({
                              contractId: '',
                              revision: 0,
                              usd: '',
                            }))
                          : [],
                      )
                    }
                  />{' '}
                  Разделить расход между договорами недвижимости
                </label>
                {parts.map((part, i) => (
                  <div key={i} className="grid gap-2 sm:grid-cols-2">
                    <label>
                      Договор {i + 1}
                      <select
                        required
                        className={field}
                        value={part.contractId}
                        onChange={(e) => {
                          const a = agreements.find(
                            (x) => x.id === e.target.value,
                          );
                          split(
                            parts.map((x, k) =>
                              k === i
                                ? {
                                    ...x,
                                    contractId: a?.id || '',
                                    revision: a?.revision || 0,
                                  }
                                : x,
                            ),
                          );
                        }}
                      >
                        <option value="">Выберите договор</option>
                        {agreements.map((a) => (
                          <option
                            value={a.id}
                            key={a.id}
                            disabled={parts.some(
                              (x, k) => i !== k && x.contractId === a.id,
                            )}
                          >
                            {a.title} · {a.reference} · {a.start} — {a.end}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Доля {i + 1}, USD
                      <input
                        required
                        className={field}
                        inputMode="decimal"
                        value={part.usd}
                        onChange={(e) =>
                          split(
                            parts.map((x, k) =>
                              k === i
                                ? {
                                    ...x,
                                    usd: e.target.value.replace(',', '.'),
                                  }
                                : x,
                            ),
                          )
                        }
                      />
                    </label>
                    {parts.length > 2 && (
                      <button
                        type="button"
                        onClick={() => split(parts.filter((_, k) => k !== i))}
                      >
                        Убрать долю {i + 1}
                      </button>
                    )}
                  </div>
                ))}
                {!!parts.length && (
                  <>
                    <p>
                      Распределено{' '}
                      {(
                        parts.reduce(
                          (s, p) => s + Math.round(Number(p.usd) * 100 || 0),
                          0,
                        ) / 100
                      ).toFixed(2)}{' '}
                      USD. Укажите основание распределения в назначении расхода.
                    </p>
                    {parts.length < Math.min(20, agreements.length) && (
                      <button
                        type="button"
                        className={button}
                        onClick={() =>
                          split([
                            ...parts,
                            { contractId: '', revision: 0, usd: '' },
                          ])
                        }
                      >
                        Добавить договор
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            {scope !== 'general' && (
              <label>
                ID исходной записи
                <input
                  key={scope}
                  className={field}
                  name="refId"
                  required
                  maxLength={128}
                />
              </label>
            )}
            <label className="sm:col-span-2">
              Назначение расхода
              <input
                className={field}
                name="memo"
                required
                minLength={2}
                maxLength={300}
                placeholder="Уборка после выезда"
              />
            </label>
            <p className="sm:col-span-2">
              Номера документов и платежей указывайте латиницей и цифрами. Для
              дробной части используйте точку. Один документ можно
              зарегистрировать только один раз.
            </p>
            <button className={button}>Передать на согласование</button>
          </form>
        </details>
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            className={field}
            type="search"
            aria-label="Поиск расхода"
            placeholder="Документ, назначение или ID"
            value={query}
            onChange={(e) => find(e.target.value)}
          />
          <select
            className={field}
            aria-label="Статус расхода"
            value={state}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Все статусы</option>
            {options(states)}
          </select>
          <select
            className={field}
            aria-label="Категория расходов"
            value={category}
            onChange={(e) => group(e.target.value)}
          >
            <option value="">Все категории</option>
            {options(groups)}
          </select>
          <button
            type="button"
            className="underline min-h-11"
            onClick={() => run()}
          >
            Обновить журнал
          </button>
        </div>
        <p role="status">
          {busy
            ? 'Обновляем журнал…'
            : message || 'Записей по фильтру — ' + shown.length}
        </p>
        {shown.slice(0, page).map((c) => {
          const transition = { id: c.id, version: c.version };
          return (
            <article
              className="space-y-2 rounded-card p-3 border [overflow-wrap:anywhere]"
              key={c.id}
            >
              <div className="flex flex-wrap justify-between gap-2">
                <strong>
                  {groups[c.category]} · {(c.amountCents / 100).toFixed(2)} USD
                </strong>
                <b>{states[c.state]}</b>
              </div>
              <p>
                {c.date} · {c.receipt} · {c.memo}
              </p>
              <p>
                {sources[c.source]} {c.refId}
              </p>
              {c.allocations?.map((a) => (
                <p key={a.contractId}>
                  {agreements.find(
                    (x) => x.id === a.contractId && x.revision === a.revision,
                  )?.reference || a.contractId}{' '}
                  · версия {a.revision} · {(a.amountCents / 100).toFixed(2)} USD
                </p>
              ))}
              {c.paymentRef && (
                <p>
                  Платёж {c.paymentRef} · {c.paidDate}
                </p>
              )}
              {c.reason && <p>Причина отмены — {c.reason}</p>}
              <details>
                <summary className="cursor-pointer">
                  История согласования
                </summary>
                <p>
                  Документ {c.id} · версия {c.version}
                </p>
                <p>Создал {c.submittedBy}</p>
                {c.approvedBy && <p>Согласовал {c.approvedBy}</p>}
                {c.paidBy && <p>Оплату подтвердил {c.paidBy}</p>}
                {c.voidBy && <p>Отменил {c.voidBy}</p>}
              </details>
              {!accountant && c.state === 'submitted' && (
                <button
                  className={button}
                  onClick={async () => {
                    if (
                      (await askConfirm(
                        'Согласовать расход по документу ' + c.receipt + '?',
                      ))
                    )
                      void run({ ...transition, action: 'approve' });
                  }}
                >
                  Согласовать
                </button>
              )}
              {c.state === 'approved' && (
                <details>
                  <summary className="cursor-pointer py-2 font-semibold">
                    Подтвердить совершённый платёж
                  </summary>
                  <form
                    className="grid gap-3"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        (await askConfirm(
                          'Платёж проведён и проверен по выписке? Отменить запись после подтверждения нельзя.',
                        ))
                      )
                        void run({
                          ...transition,
                          action: 'pay',
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                        });
                    }}
                  >
                    <label>
                      Сумма из выписки в USD
                      <input
                        className={field}
                        name="amountUsd"
                        inputMode="decimal"
                        required
                      />
                    </label>
                    <label>
                      Дата оплаты
                      <input
                        className={field}
                        name="paidDate"
                        type="date"
                        max={today}
                        min={c.date}
                        required
                      />
                    </label>
                    <label>
                      Номер платежа
                      <input
                        className={field}
                        name="paymentRef"
                        required
                        minLength={4}
                        maxLength={128}
                      />
                    </label>
                    <button className={button}>Подтвердить по выписке</button>
                  </form>
                </details>
              )}
              {!accountant &&
                (c.state === 'submitted' || c.state === 'approved') && (
                  <details>
                    <summary className="cursor-pointer py-2">
                      Отменить расход
                    </summary>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (
                          (await askConfirm(
                            'Отменить расход? Номер документа останется в журнале.',
                          ))
                        )
                          void run({
                            ...transition,
                            action: 'void',
                            reason: new FormData(e.currentTarget).get('reason'),
                          });
                      }}
                    >
                      <label>
                        Причина отмены
                        <input
                          className={field}
                          name="reason"
                          minLength={3}
                          maxLength={200}
                          required
                        />
                      </label>
                      <button className="p-3 text-danger">
                        Подтвердить отмену
                      </button>
                    </form>
                  </details>
                )}
            </article>
          );
        })}
        {shown.length > page && (
          <button className={button} onClick={() => limit(page + 25)}>
            Показать ещё
          </button>
        )}
      </fieldset>
    </section>
  );
}
