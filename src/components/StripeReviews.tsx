import React, { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';

type Outcome = 'reconciled' | 'escalated' | 'correction_required';
type Workflow = 'new' | 'claimed' | 'documented';
interface StripeReview {
  workflow?: Workflow;
  mine?: boolean;
  outcome?: Outcome | null;
  reference?: string | null;
  claimedAt?: string | null;
  documentedAt?: string | null;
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
    && [item.type, item.status, item.currency, item.sessionId, item.createdAt, item.outcome, item.reference, item.claimedAt, item.documentedAt]
      .every(value => value == null || typeof value === 'string')
    && (item.workflow == null || ['new','claimed','documented'].includes(item.workflow))
    && (item.mine == null || typeof item.mine === 'boolean')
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
  const [stage, setStage] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const current = rows.find(row => row.id === selected);
  const workflows = {
    new: t('Новая', 'New'),
    claimed: t('В работе', 'In progress'),
    documented: t('Результат записан', 'Documented'),
  };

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
    if (value === 'open') return t('Открыто', 'Open');
    if (value === 'unmatched') return t('Совпадение не найдено', 'Unmatched');
    return value || t('Статус неизвестен', 'Status unknown');
  };
  const statuses = [...new Set(rows.map(row => row.status).filter(Boolean))].sort();
  const types = [...new Set(rows.map(row => row.type).filter(Boolean))].sort();
  const term = query.trim().toLowerCase();
  const visible = rows.filter(row =>
    (!status || row.status === status) &&
    (!stage || (stage === 'mine' ? row.mine && row.workflow === 'claimed' : row.workflow === stage)) &&
    (!eventType || row.type === eventType) &&
    (!day || timestamp(row.createdAt).startsWith(day)) &&
    (!term || [row.id, row.reference, row.sessionId, ...(row.invoiceIds || [])].some(id => id?.toLowerCase().includes(term)))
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
          <h3 id="stripe-review-title" className="text-base font-semibold">{t('Ручная сверка операций Stripe', 'Stripe manual review')}</h3>
          <p className="text-slate-600">{t('После сохранения результата сумма, статус платежа и блокировки останутся прежними.',
            'Recording a review leaves financial status, amounts and holds unchanged.')}</p>
        </div>
        <button type="button" disabled={state === 'loading' || loadingMore} onClick={() => setRequest({ cursor: null })}
          className="rounded-xl bg-teal-900 px-4 py-2.5 font-semibold text-white disabled:opacity-60">
          {t('Обновить', 'Refresh')}
        </button>
      </div>
      {state === 'loading' && <p role="status">{t('Загружаем события…', 'Loading events…')}</p>}
      {state === 'denied' && <p role="alert">{t('Чтобы посмотреть события, войдите как администратор.', 'Sign in as an administrator to view events.')}</p>}
      {state === 'error' && <p role="alert">{t('Не удалось загрузить события. Нажмите «Обновить».', 'Unable to load the queue. Please retry.')}</p>}
      {state === 'ready' && (rows.length === 0 ? (
        <p role="status">{t('В очереди нет событий.', 'No events in the queue.')}</p>
      ) : (
        <>
          <p className="text-slate-600">{t('Фильтры применяются только к загруженным событиям. После обновления откроется первая страница.',
            'Filters apply only to loaded events. Refresh returns to the first page.')}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className="min-w-0">{t('Поиск по ID или коду сверки', 'Search IDs or review codes')}
              <input className={control} type="search" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
            </label>
            <label className="min-w-0">{t('Статус', 'Status')}
              <select className={control} value={status} onChange={e => setStatus(e.target.value)}>
                <option value="">{t('Все статусы', 'All statuses')}</option>
                {[...new Set([...statuses, status])].filter(Boolean).map(s => <option key={s} value={s}>{statusText(s)}</option>)}
              </select>
            </label>
            <label className="min-w-0">{t('Этап сверки', 'Review stage')}
              <select className={control} value={stage} onChange={e => setStage(e.target.value)}>
                <option value="">{t('Все этапы', 'All stages')}</option>
                <option value="mine">{t('У меня в работе', 'Assigned to me')}</option>
                {Object.entries(workflows).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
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
            <button type="button" onClick={() => { setQuery(''); setDay(''); setStage(''); setStatus(''); setEventType(''); }}
              className="py-2 font-medium text-teal-900 underline">{t('Сбросить фильтры', 'Reset filters')}</button>
          </div>
          {!visible.length && <p>{t('Событий не найдено. Измените условия поиска или сбросьте фильтры.', 'No matches. Adjust your filters.')}</p>}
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
                  <div><dt className="text-slate-600">{t('Сумма операции', 'Event amount')}</dt><dd className="font-semibold tabular-nums">{amount(row)}</dd></div>
                  <div><dt className="text-slate-600">{t('Платёжная сессия', 'Session')}</dt><dd className="select-all break-all font-mono">{row.sessionId || '—'}</dd></div>
                  <div className="sm:col-span-2"><dt className="text-slate-600">{t('Счета', 'Invoices')}</dt>
                    {row.invoiceIds?.length ? row.invoiceIds.map(id => <dd key={id} className="select-all break-all font-mono">{id}</dd>) : <dd>—</dd>}
                  </div>
                </dl>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2">
                  <span>{row.workflow ? workflows[row.workflow] : t('Этап неизвестен', 'Unknown stage')}
                    {row.workflow === 'claimed' && row.mine && t(' · назначено вам', ' · assigned to you')}
                  </span>
                  <button type="button" disabled={loadingMore} onClick={() => setSelected(row.id)}
                    aria-label={t(`Сверка события ${row.id}`, `Review event ${row.id}`)}
                    className="rounded-xl border border-teal-900 px-4 py-2 font-semibold text-teal-900 disabled:opacity-60">
                    {t('Сверка', 'Review')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {pageError && <p role="alert">{t('Не удалось загрузить следующие события. Попробуйте ещё раз.', 'Could not load the next page. Please retry.')}</p>}
          {nextCursor && (
            <button type="button" disabled={loadingMore} onClick={() => setRequest({ cursor: nextCursor })}
              className="w-full rounded-xl border border-teal-900 p-3 font-semibold text-teal-900 disabled:opacity-60">
              {loadingMore ? t('Загружаем…', 'Loading…') : t('Загрузить ещё', 'Load more')}
            </button>
          )}
        </>
      ))}
      {current && (
        <ReviewDialog row={current} onClose={() => setSelected(null)}
          onDenied={() => { setSelected(null); setRows([]); setState('denied'); }}
          onUpdate={(patch: Partial<StripeReview>) => setRows(prev => prev.map(row =>
            row.id === current.id ? { ...row, ...patch } : row
          ))}
        />
      )}
    </section>
  );
}

const referencePattern = /^[A-Za-z0-9][A-Za-z0-9._:/-]{3,99}$/;

function ReviewDialog({row, onClose, onDenied, onUpdate}: {
  row: StripeReview;
  onClose: () => void;
  onDenied: () => void;
  onUpdate: (patch: Partial<StripeReview>) => void;
}) {
  const { t } = useLanguage();
  const modal = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const feedback = useRef<HTMLParagraphElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [outcome, setOutcome] = useState<Outcome | ''>('');
  const [reference, setReference] = useState('');
  const outcomes: Record<Outcome, string> = {
    reconciled: t('Данные совпадают', 'Records match'),
    escalated: t('Передано на дополнительную проверку', 'Escalated for further review'),
    correction_required: t('Требуется исправление', 'Correction required'),
  };

  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!busy && (notice || error)) feedback.current?.focus();
  }, [busy, notice, error]);

  const close = () => {
    if (lock.current) return;
    modal.current?.close();
    onClose();
  };

  async function submit(action: 'claim' | 'document') {
    if (lock.current) return;
    if (action === 'claim' && row.workflow !== 'new') return;
    if (action === 'document' && (!row.mine || row.workflow !== 'claimed')) return;
    const code = reference.trim();
    if (action === 'document' && (!outcome || !referencePattern.test(code))) {
      setError(t('Выберите результат сверки и проверьте формат кода.', 'Select an outcome and check the reference format.'));
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const headers = await authHeaders();
      if (!headers.Authorization) return onDenied();
      const response = await fetch('/api/ledger/stripe-reviews/action', {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20000), headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({id: row.id, action, ...(action === 'document' ? { outcome, reference: code } : {})}),
      });
      if (response.status === 401 || response.status === 403) return onDenied();
      if (response.status === 409) {
        setError(t('Обновите очередь и проверьте запись. Возможно, событие уже взяли в работу, результат изменился или такой код уже используется.',
          'Assignment, outcome or reference conflict. Refresh the queue and check the event.'));
        return;
      }
      if (response.status === 404) {
        setError(t('Событие не найдено. Обновите очередь.', 'Event not found. Refresh the queue.'));
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      const workflow = action === 'claim' ? 'claimed' : 'documented';
      if (action === 'claim' && result?.id === row.id && result.workflow === 'documented' && result.duplicate === true) {
        onUpdate({workflow: 'documented', mine: true});
        setNotice(t('Результат уже сохранён. Обновите очередь, чтобы увидеть подробности.',
          'The review is already documented. Refresh the queue to see the details.'));
        return;
      }
      if (result?.id !== row.id || result.workflow !== workflow || typeof result.duplicate !== 'boolean') throw new Error();
      onUpdate({ workflow, mine: true, ...(action === 'document' && outcome ? {outcome, reference: code} : {}) });
      setNotice(result.duplicate ? t('Действие уже зарегистрировано.', 'This action was already recorded.')
        : action === 'claim' ? t('Теперь вы отвечаете за сверку.', 'Review assigned to you.')
        : t('Результат записан.', 'Outcome recorded.'));
    } catch {
      setError(t('Не удалось подтвердить сохранение. Обновите очередь и проверьте событие, прежде чем повторить попытку.',
        'Save not confirmed. Refresh the queue and check the event before retrying.'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={modal} aria-labelledby="stripe-dialog-title" aria-describedby="stripe-dialog-effect"
      onCancel={e => { e.preventDefault(); close(); }}
      className="m-auto max-h-[90dvh] w-[min(30rem,calc(100vw-2rem))] space-y-4 overflow-y-auto rounded-2xl p-5 text-sm text-slate-900 backdrop:bg-black/50">
      <h3 id="stripe-dialog-title" className="font-semibold text-base">{t('Сверка события Stripe', 'Stripe event review')}</h3>
      <p className="break-all font-mono">{row.id}</p>
      <p id="stripe-dialog-effect" className="rounded-xl bg-amber-50 p-3 text-amber-950">
        {t('Здесь можно сохранить результат сверки. Платежи и блокировки останутся без изменений.',
          'Only the review outcome is recorded here. Transactions and holds remain unchanged.')}
      </p>
      <p ref={feedback} tabIndex={-1} role={error ? 'alert' : 'status'}
        className={error ? 'text-red-800' : 'text-teal-900'}>
        {busy ? t('Сохраняем…', 'Saving…') : error || notice}
      </p>
      {!row.workflow && <p>{t('Этап сверки неизвестен. Обновите очередь.', 'Unknown review stage. Refresh the queue.')}</p>}
      {row.claimedAt && <p>{t('Назначено (UTC)', 'Assigned (UTC)')} {timestamp(row.claimedAt)}</p>}
      {row.workflow === 'new' && (
        <button type="button" disabled={busy} onClick={() => void submit('claim')}
          className="w-full rounded-xl bg-teal-900 p-3 font-semibold text-white disabled:opacity-60">
          {t('Взять в работу', 'Claim review')}
        </button>
      )}
      {row.workflow === 'claimed' && !row.mine && <p>{t('Сверку ведёт другой администратор.', 'Another administrator is handling this review.')}</p>}
      {row.workflow === 'claimed' && row.mine && (
        <form onSubmit={e => { e.preventDefault(); void submit('document'); }}>
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            <label className="block">{t('Результат сверки', 'Review outcome')}
              <select required className={control} value={outcome} onChange={e => setOutcome(e.target.value as Outcome)}>
                <option value="">{t('Выберите результат', 'Choose outcome')}</option>
                {Object.entries(outcomes).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
              </select>
            </label>
            <label className="block">{t('Уникальный код сверки', 'Unique review reference')}
              <input className={control} value={reference} required minLength={4} maxLength={100} autoComplete="off"
                aria-describedby="stripe-reference-hint" onChange={e => setReference(e.target.value)} />
            </label>
            <p id="stripe-reference-hint" className="text-slate-600">
              {t('Введите от 4 до 100 символов. Первый символ должен быть латинской буквой или цифрой. Не указывайте личные данные.',
                'No personal data. Start with a letter or digit. Use 4–100 characters.')} <code>A–Z a–z 0–9 . _ : / -</code>
            </p>
            <button type="submit" className="w-full rounded-xl bg-teal-900 p-3 font-semibold text-white">
              {t('Записать результат', 'Record outcome')}
            </button>
          </fieldset>
        </form>
      )}
      {row.workflow === 'documented' && (
        <dl className="space-y-1">
          <dt>{t('Результат сверки', 'Review outcome')}</dt><dd className="font-medium">{row.outcome ? outcomes[row.outcome] || '—' : '—'}</dd>
          <dt>{t('Код сверки', 'Review reference')}</dt><dd className="break-all font-mono">{row.reference || '—'}</dd>
          {row.documentedAt && <><dt>{t('Записано (UTC)', 'Recorded (UTC)')}</dt><dd>{timestamp(row.documentedAt)}</dd></>}
        </dl>
      )}
      <button type="button" disabled={busy} onClick={close} className="w-full rounded-xl border border-teal-900 p-3 font-semibold text-teal-900">
        {t('Закрыть', 'Close')}
      </button>
    </dialog>
  );
}
