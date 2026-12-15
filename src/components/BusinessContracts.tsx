import { askConfirm } from './ConfirmDialog';
import React, { useState, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import {
  contractModes,
  contractSources,
  periodStatus,
  type BusinessContract,
  type ContractDraft,
  type Option,
  type AssetSource,
} from '../domain/businessContracts';
import { phuketDay } from '../domain/guides';

const control = 'min-h-11 p-2 rounded-lg border bg-white w-full min-w-0';
const button =
  'rounded-xl border border-stone-200 p-3 min-h-11 disabled:opacity-60 hover:bg-stone-50';
class AccessDenied extends Error {}
async function request<T>(body: object): Promise<T> {
  const response = await fetch('/api/admin/contracts', {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(18000),
  });
  if (response.status === 401 || response.status === 403)
    throw new AccessDenied(
      'Доступ к реестру закрыт. Проверьте учётную запись и права.',
    );
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(
      data?.error ||
        'Нет доступа к реестру. Проверьте подключение к серверу и права.',
    );
  return data;
}
function blank(destinationId: string): ContractDraft {
  return {
    id: crypto.randomUUID(),
    revision: 0,
    assetSource: 'properties',
    assetId: '',
    destinationId,
    mode: 'managed',
    partnerId: null,
    counterparty: '',
    start: phuketDay(Date.now()),
    end: '',
    reference: '',
    rateBps: 0,
    terms: '',
  };
}
function message(e: unknown) {
  return e instanceof Error && e.name === 'Error'
    ? e.message
    : 'Не удалось подтвердить результат. Обновите список и проверьте запись.';
}
export default function BusinessContracts({
  destination,
}: {
  destination: string;
}) {
  return <Registry key={destination} destination={destination} />;
}
function Registry({ destination }: { destination: string; key?: string }) {
  const [rows, set] = useState<BusinessContract[]>([]);
  const [query, search] = useState(''),
    [mode, choose] = useState('');
  const [cursor, page] = useState<string | null>(null);
  const [draft, edit] = useState<ContractDraft | null>(null);
  const [busy, wait] = useState(false),
    [notice, say] = useState('');
  const [reason, explain] = useState(''),
    [voiding, cancel] = useState(false);
  const [history, versions] = useState<BusinessContract[]>([]),
    [after, more] = useState<number | null>(null);
  const [historyId, view] = useState('');
  function handleFailure(e: unknown) {
    if (e instanceof AccessDenied) {
      set([]);
      page(null);
      edit(null);
      view('');
      versions([]);
    }
    say(message(e));
  }
  async function load(start: string | null = null) {
    wait(true);
    say('');
    try {
      const data = await request<{
        rows: BusinessContract[];
        cursor: string | null;
      }>({ action: 'list', destinationId: destination, cursor: start });
      set((old) =>
        start
          ? [
              ...new Map(
                [...old, ...data.rows].map((r) => [r.id, r] as const),
              ).values(),
            ]
          : data.rows,
      );
      page(data.cursor);
    } catch (e) {
      handleFailure(e);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function show(contractId: string, start: number | null = null) {
    wait(true);
    say('');
    try {
      const data = await request<{
        rows: BusinessContract[];
        cursor: number | null;
      }>({
        action: 'history',
        destinationId: destination,
        contractId,
        cursor: start,
      });
      versions((old) => (start ? [...old, ...data.rows] : data.rows));
      more(data.cursor);
      view(contractId);
    } catch (e) {
      handleFailure(e);
    } finally {
      wait(false);
    }
  }
  function open(item: BusinessContract | null, revoke = false) {
    const next = blank(destination);
    if (item)
      Object.keys(next).forEach((k) =>
        Object.assign(next, { [k]: item[k as keyof ContractDraft] }),
      );
    edit(next);
    cancel(revoke);
    explain('');
    say('');
    view('');
  }
  async function save() {
    if (!draft || busy) return;
    if (
      !(await askConfirm(
        voiding
          ? 'Аннулировать запись? Она останется в истории.'
          : 'Сохранить условия в реестре? Платёжные настройки останутся прежними.',
      ))
    )
      return;
    wait(true);
    say('');
    try {
      const { record } = await request<{ record: BusinessContract }>({
        action: voiding ? 'void' : 'save',
        draft,
        reason,
      });
      set((old) => [record, ...old.filter((r) => r.id !== record.id)]);
      edit(null);
      say(voiding ? 'Запись аннулирована.' : 'Договор сохранён.');
      search('');
      choose('');
    } catch (e) {
      handleFailure(e);
    } finally {
      wait(false);
    }
  }
  const visible = rows.filter(
    (r) =>
      (!mode || r.mode === mode) &&
      [
        r.title,
        r.reference,
        r.counterparty,
        r.id,
        r.assetId,
        r.partnerId,
        r.ownerId,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const today = phuketDay(Date.now());
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]"
    >
      <p>
        Здесь хранятся условия договоров и внутренних решений. Получатель
        платежа и расчёт комиссии на сайте настраиваются отдельно.
      </p>
      {draft ? (
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <h3 className="font-bold text-lg">
            {voiding
              ? 'Аннулирование'
              : draft.revision
                ? 'Изменение условий'
                : 'Новая запись'}
          </h3>
          {voiding ? (
            <p>
              {draft.reference} · {draft.counterparty} · {draft.start} —{' '}
              {draft.end}
            </p>
          ) : (
            <>
              {draft.revision ? (
                <p>
                  {contractSources[draft.assetSource]} · {draft.assetId}
                </p>
              ) : (
                <Assets
                  destination={destination}
                  value={draft}
                  onChange={edit}
                />
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <label>
                  Модель работы
                  <select
                    className={control}
                    value={draft.mode}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        mode: e.target.value as ContractDraft['mode'],
                      })
                    }
                  >
                    {Object.entries(contractModes).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Номер документа
                  <input
                    required
                    maxLength={120}
                    value={draft.reference}
                    className={control}
                    onChange={(e) =>
                      edit({ ...draft, reference: e.target.value })
                    }
                  />
                </label>
                <label>
                  Контрагент или собственная компания
                  <input
                    className={control}
                    required
                    maxLength={180}
                    value={draft.counterparty}
                    onChange={(e) =>
                      edit({ ...draft, counterparty: e.target.value })
                    }
                  />
                </label>
                <label>
                  ID партнёра, если есть
                  <input
                    className={control}
                    maxLength={128}
                    value={draft.partnerId ?? ''}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        partnerId: e.target.value.trim() || null,
                      })
                    }
                  />
                </label>
                <label>
                  Начало действия
                  <input
                    type="date"
                    className={control}
                    required
                    value={draft.start}
                    onChange={(e) => edit({ ...draft, start: e.target.value })}
                  />
                </label>
                <label>
                  Окончание включительно
                  <input
                    type="date"
                    className={control}
                    min={draft.start}
                    required
                    value={draft.end}
                    onChange={(e) => edit({ ...draft, end: e.target.value })}
                  />
                </label>
                <label>
                  Вознаграждение платформы, %
                  <input
                    className={control}
                    required
                    type="number"
                    step=".01"
                    min="0"
                    max="100"
                    defaultValue={draft.rateBps / 100}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        rateBps: Math.round(Number(e.target.value) * 100),
                      })
                    }
                  />
                </label>
              </div>
              <label>
                Условия расчётов
                <textarea
                  className={control}
                  placeholder="Укажите базу расчёта, сроки выплат и порядок компенсации расходов. Не добавляйте платёжные реквизиты."
                  required
                  rows={4}
                  maxLength={2400}
                  value={draft.terms}
                  onChange={(e) => edit({ ...draft, terms: e.target.value })}
                />
              </label>
            </>
          )}
          {draft.revision > 0 && (
            <label>
              Причина изменения
              <input
                required
                className={control}
                maxLength={350}
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              className="p-3 rounded-xl bg-teal-900 text-white disabled:opacity-50"
              disabled={!draft.assetId}
            >
              {voiding ? 'Аннулировать запись' : 'Сохранить договор'}
            </button>
            <button
              type="button"
              className={button}
              onClick={async () => {
                if ((await askConfirm('Закрыть без сохранения?'))) {
                  edit(null);
                  say('');
                }
              }}
            >
              Отмена
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <button
              className="p-3 rounded-xl bg-teal-900 text-white"
              onClick={() => open(null)}
            >
              Добавить договор
            </button>
            <button
              className={button}
              onClick={() => {
                view('');
                void load();
              }}
            >
              Обновить
            </button>
          </div>
          <input
            className={control}
            type="search"
            aria-label="Поиск по загруженным договорам"
            placeholder="Документ, контрагент, объект или ID"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            className={control}
            aria-label="Фильтр модели работы"
            value={mode}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Все модели работы</option>
            {Object.entries(contractModes).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <p>
            Найдено среди загруженных записей — {visible.length} из{' '}
            {rows.length}.
          </p>
          {visible.map((c) => (
            <article className="rounded-xl border p-4 space-y-2" key={c.id}>
              <p className="font-semibold text-teal-900">
                {periodStatus(c, today)} · {contractModes[c.mode]}
              </p>
              <h3 className="font-semibold text-lg">
                {c.title} · {c.reference}
              </h3>
              <p>
                {c.counterparty} · {c.start} — {c.end} · {c.rateBps / 100}%
              </p>
              <p className="whitespace-pre-line">{c.terms}</p>
              <p className="text-xs">
                {contractSources[c.assetSource]} · {c.assetId} · ID владельца{' '}
                {c.ownerId} {c.partnerId && ' · ID партнёра ' + c.partnerId}
              </p>
              <div className="flex gap-2 flex-wrap">
                <button
                  className={button}
                  onClick={() =>
                    historyId === c.id ? view('') : void show(c.id)
                  }
                >
                  История · {c.revision}
                </button>
                {c.state === 'active' && (
                  <>
                    <button className={button} onClick={() => open(c)}>
                      Изменить
                    </button>
                    <button className={button} onClick={() => open(c, true)}>
                      Аннулировать
                    </button>
                  </>
                )}
              </div>
              {historyId === c.id && (
                <>
                  <ol>
                    {history.map((h) => (
                      <li key={h.revision} className="py-2 border-t">
                        <b>
                          Версия {h.revision} ·{' '}
                          {h.state === 'void' ? 'Аннулирование' : h.reference}
                        </b>
                        <p>
                          {new Date(h.updatedAt).toLocaleString('ru-RU', {
                            timeZone: 'Asia/Bangkok',
                          })}{' '}
                          · Пхукет · {h.updatedBy}
                        </p>
                        <p>
                          {contractModes[h.mode]} · {h.counterparty} · {h.start}{' '}
                          — {h.end} · {h.rateBps / 100}%
                        </p>
                        <p>{h.terms}</p>
                        <p>Основание — {h.reason}</p>
                      </li>
                    ))}
                  </ol>
                  {after && (
                    <button
                      className={button}
                      onClick={() => show(c.id, after)}
                    >
                      Ранее
                    </button>
                  )}
                </>
              )}
            </article>
          ))}
          {cursor && (
            <button className={button} onClick={() => load(cursor)}>
              Загрузить ещё
            </button>
          )}
        </>
      )}
      <p role="status">{busy ? 'Загрузка…' : notice}</p>
    </fieldset>
  );
}
function Assets({
  destination,
  value,
  onChange,
}: {
  destination: string;
  value: ContractDraft;
  onChange: (d: ContractDraft) => void;
}) {
  const [rows, set] = useState<Option[]>([]),
    [page, next] = useState<string | null>(null);
  const [error, say] = useState(''),
    [loading, wait] = useState(false);
  const source = value.assetSource;
  const [reload, update] = useState(0);
  const [start, from] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    wait(true);
    say('');
    request<{ rows: Option[]; cursor: string | null }>({
      action: 'assets',
      destinationId: destination,
      assetSource: source,
      cursor: start,
    })
      .then((data) => {
        if (active) {
          set((old) => (start ? [...old, ...data.rows] : data.rows));
          next(data.cursor);
        }
      })
      .catch((e) => {
        if (active) {
          if (e instanceof AccessDenied) set([]);
          say(message(e));
        }
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [source, start, reload, destination]);
  return (
    <>
      <label>
        Раздел
        <select
          className={control}
          value={source}
          onChange={(e) => {
            set([]);
            next(null);
            from(null);
            onChange({
              ...value,
              assetSource: e.target.value as AssetSource,
              assetId: '',
              partnerId: null,
            });
          }}
        >
          {Object.entries(contractSources).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Объект или предложение
        <select
          className={control}
          required
          value={value.assetId}
          onChange={(e) =>
            onChange({
              ...value,
              assetId: e.target.value,
              partnerId:
                rows.find((a) => a.id === e.target.value)?.partnerId ?? null,
            })
          }
        >
          <option value="">
            {loading
              ? 'Загрузка…'
              : rows.length
                ? 'Выберите запись'
                : 'Нет доступных записей'}
          </option>
          {rows.map((row) => (
            <option key={row.id} value={row.id}>
              {row.title} · {row.id}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <button
          type="button"
          className={button}
          onClick={() => update(reload + 1)}
        >
          {error} Повторить
        </button>
      ) : (
        page && (
          <button
            disabled={loading}
            className={button}
            type="button"
            onClick={() => from(page)}
          >
            Загрузить ещё объекты
          </button>
        )
      )}
    </>
  );
}
