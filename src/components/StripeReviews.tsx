import React, { useEffect, useState } from 'react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';

interface StripeReview {
  id: string;
  type?: string | null;
  status?: string | null;
  amountCents?: number | null;
  currency?: string | null;
  invoiceIds?: string[] | null;
  sessionId?: string | null;
  createdAt?: string | null;
}

function isReview(row: unknown): row is StripeReview {
  if (!row || typeof row !== 'object') return false;
  const item = row as Partial<StripeReview>;
  return typeof item.id === 'string' && !!item.id.trim()
    && [item.type, item.status, item.currency, item.sessionId, item.createdAt]
      .every(value => value == null || typeof value === 'string')
    && (item.amountCents == null || Number.isSafeInteger(item.amountCents))
    && (item.invoiceIds == null || (Array.isArray(item.invoiceIds) &&
      item.invoiceIds.every(id => typeof id === 'string')));
}

function timestamp(iso?: string | null) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return '';
  return new Date(iso).toISOString().slice(0, 19).replace('T', ' ');
}

const control = 'rounded-xl border border-slate-300 p-2.5 bg-white min-w-0 w-full text-sm text-slate-900';

export default function StripeReviews() {
  const { t } = useLanguage();
  const [rows, setRows] = useState<StripeReview[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'denied' | 'error'>('loading');
  const [request, setRequest] = useState<{cursor: string | null}>({cursor:null});
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState(false);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [eventType, setEventType] = useState('');
  const [day, setDay] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const { cursor } = request;
    setPageError(false);
    setLoadingMore(Boolean(cursor));
    if (!cursor) {
      setRows([]);
      setNextCursor(null);
      setState('loading');
    }
    async function load() {
      try {
        const headers = await authHeaders();
        if (signal.aborted) return;
        if (!headers.Authorization) {
          setRows([]);
          setState('denied');
          return;
        }
        const suffix = cursor ? '?cursor=' + encodeURIComponent(cursor) : '';
        const response = await fetch('/api/ledger/stripe-reviews' + suffix, {
          method: 'GET', headers, cache: 'no-store', signal,
        });
        if (signal.aborted) return;
        if (response.status === 401 || response.status === 403) {
          setRows([]);
          setState('denied');
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (signal.aborted) return;
        if (!Array.isArray(data?.items) || !data.items.every(isReview)) throw new Error();
        const items: StripeReview[] = data.items;
        if (data.nextCursor != null && (typeof data.nextCursor !== 'string' ||
            !data.nextCursor || data.nextCursor === cursor || !items.length)) throw new Error();
        setNextCursor(data.nextCursor ?? null);
        setRows(previous => {
          const all = new Map<string, StripeReview>();
          if (cursor) for (const row of previous) all.set(row.id, row);
          for (const row of items) all.set(row.id, row);
          return Array.from(all.values());
        });
        setState('ready');
      } catch {
        if (!signal.aborted) {
          if (cursor) setPageError(true);
          else setState('error');
        }
      } finally {
        if (!signal.aborted) setLoadingMore(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [request]);

  const statusText = (value?: string | null) => {
    if (value === 'open') return t('Ожидает сверки', 'Awaiting review');
    if (value === 'unmatched') return t('Нет соответствия', 'Unmatched');
    return value || t('Статус неизвестен', 'Status unknown');
  };
  const statuses = [...new Set(rows.map(row => row.status).filter(Boolean))].sort();
  const types = [...new Set(rows.map(row => row.type).filter(Boolean))].sort();
  const term = query.trim().toLowerCase();
  const visible = rows.filter(row =>
    (!status || row.status === status) &&
    (!eventType || row.type === eventType) &&
    (!day || timestamp(row.createdAt).startsWith(day)) &&
    (!term || [row.id, row.sessionId, ...(row.invoiceIds || [])].some(id => id?.toLowerCase().includes(term)))
  );

  function amount(row: StripeReview) {
    if (row.amountCents == null) return '—';
    // Only USD has a two-decimal guarantee in this ledger. Preserve other Stripe amounts verbatim.
    const currency = row.currency?.toUpperCase();
    if (currency === 'USD') return (row.amountCents / 100).toFixed(2) + ' USD';
    return [row.amountCents, t('в минимальных единицах', 'minor units'), currency || t('валюта неизвестна', 'currency unknown')].join(' ');
  }

  return (
    <section aria-labelledby="stripe-review-title" className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="stripe-review-title" className="text-base font-semibold">{t('Ручная сверка Stripe', 'Stripe manual review')}</h3>
          <p className="text-slate-600">{t('Только просмотр. Событие в очереди не подтверждает оплату или возврат.',
            'Read only. A queued event does not confirm a payment or refund.')}</p>
        </div>
        <button type="button" disabled={state === 'loading' || loadingMore} onClick={() => setRequest({ cursor: null })}
          className="rounded-xl bg-teal-900 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
          {t('Обновить', 'Refresh')}
        </button>
      </div>
      {state === 'loading' && <p role="status">{t('Загружаем события…', 'Loading events…')}</p>}
      {state === 'denied' && <p role="alert">{t('Для просмотра войдите как администратор.', 'Sign in as an administrator to view events.')}</p>}
      {state === 'error' && <p role="alert">{t('Не удалось загрузить очередь. Повторите запрос.', 'Unable to load the queue. Please retry.')}</p>}
      {state === 'ready' && (rows.length === 0 ? (
        <p role="status">{t('В очереди нет событий.', 'No events in the queue.')}</p>
      ) : (
        <>
          <p className="text-slate-600">{t('Фильтры действуют только на загруженные события. Обновление возвращает к первой странице.',
            'Filters apply only to loaded events. Refresh returns to the first page.')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="min-w-0">{t('ID события, счёта или сессии', 'Event, invoice or session ID')}
              <input className={control} type="search" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <label className="min-w-0">{t('Статус', 'Status')}
              <select className={control} value={status} onChange={e => setStatus(e.target.value)}>
                <option value="">{t('Все статусы', 'All statuses')}</option>
                {[...new Set([...statuses, status])].filter(Boolean).map(s => <option key={s} value={s}>{statusText(s)}</option>)}
              </select>
            </label>
            <label className="min-w-0">{t('Тип события', 'Event type')}
              <select className={control} value={eventType} onChange={e => setEventType(e.target.value)}>
                <option value="">{t('Все типы', 'All types')}</option>
                {[...new Set([...types, eventType])].filter(Boolean).map(type => <option key={type} value={type}>{type}</option>)}
              </select>
            </label>
            <label className="min-w-0">{t('Дата (UTC)', 'Date (UTC)')}
              <input className={control} type="date" value={day} onChange={e => setDay(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status">{t(`Показано ${visible.length} из ${rows.length} загруженных событий`,
              `Showing ${visible.length} of ${rows.length} loaded events`)}</p>
            <button type="button" onClick={() => { setQuery(''); setDay(''); setStatus(''); setEventType(''); }}
              className="py-2 font-medium text-teal-900 underline">{t('Сбросить фильтры', 'Reset filters')}</button>
          </div>
          {!visible.length && <p>{t('Нет совпадений. Измените фильтры.', 'No matches. Adjust your filters.')}</p>}
          <ul className="max-h-[60vh] space-y-3 overflow-y-auto">
            {visible.map(row => (
              <li key={row.id} className="space-y-2 break-words rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="min-w-0 break-all">{row.type || t('Тип неизвестен', 'Type unknown')}</strong>
                  <span className="rounded-lg bg-amber-50 px-2 py-1 text-amber-900">{statusText(row.status)}</span>
                </div>
                <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <div><dt className="text-slate-600">{t('Событие', 'Event')}</dt><dd className="select-all break-all font-mono">{row.id}</dd></div>
                  <div><dt className="text-slate-600">{t('Создано (UTC)', 'Created (UTC)')}</dt><dd>{timestamp(row.createdAt) || '—'}</dd></div>
                  <div><dt className="text-slate-600">{t('Сумма события', 'Event amount')}</dt><dd className="font-semibold tabular-nums">{amount(row)}</dd></div>
                  <div><dt className="text-slate-600">{t('Сессия', 'Session')}</dt><dd className="select-all break-all font-mono">{row.sessionId || '—'}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-slate-600">{t('Счета', 'Invoices')}</dt>
                    {row.invoiceIds?.length ? row.invoiceIds.map(id => <dd key={id} className="select-all break-all font-mono">{id}</dd>) : <dd>—</dd>}
                  </div>
                </dl>
              </li>
            ))}
          </ul>
          {pageError && <p role="alert">{t('Не удалось загрузить следующую страницу. Повторите запрос.', 'Could not load the next page. Please retry.')}</p>}
          {nextCursor && (
            <button type="button" disabled={loadingMore} onClick={() => setRequest({ cursor: nextCursor })}
              className="w-full rounded-xl border border-teal-900 p-3 font-semibold text-teal-900 disabled:opacity-60">
              {loadingMore ? t('Загружаем…', 'Loading…') : t('Загрузить ещё', 'Load more')}
            </button>
          )}
        </>
      ))}
    </section>
  );
}
