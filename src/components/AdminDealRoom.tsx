import { askConfirm } from './ConfirmDialog';
import { destinationDay } from '../domain/destinationClock';
import { useCallback, useEffect, useState } from 'react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import {
  ENTRY_KINDS,
  ENTRY_KIND_LABEL,
  ENTRY_STATUS_LABEL,
  defaultStatusFor,
  handoverProgress,
  paymentSummary,
  sortEntries,
  todayLocal,
  type EntryInput,
} from '../domain/dealRoom';
import { addDealEntry, deleteDealEntry, fetchDealEntries, setDealEntryStatus } from '../services/projectChain';
import { uploadFile, validateUpload } from '../services/uploads';
import type { Deal, DealEntry, DealEntryKind } from '../types';

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const btn = 'rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50';

const blank = (kind: DealEntryKind = 'payment'): EntryInput & { amount: string } => ({
  kind, title: '', titleRu: '', body: '', bodyRu: '', date: todayLocal(), amount: '', url: '', status: defaultStatusFor(kind),
});

/** What the buyer sees in their deal room is written here: schedule, meetings, papers, snags, messages. */
export default function AdminDealRoom({ deal, currentUid }: { deal: Deal; currentUid: string }) {
  const { t, lang } = useLanguage();
  const L = lang === 'ru' ? 'ru' : 'en';
  const { formatPrice } = useCurrency();
  const [entries, setEntries] = useState<DealEntry[]>([]);
  const [form, setForm] = useState(blank());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => setEntries(await fetchDealEntries(deal.id, currentUid, true)), [deal.id, currentUid]);

  const guard = useCallback(async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Не удалось сохранить', 'Could not save'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  useEffect(() => {
    void guard(load);
  }, [load]); // eslint-disable-line react-hooks/exhaustive-deps

  const readOnly = 'saleUnitId' in deal && (deal.stage === 'closed' || deal.stage === 'lost');
  const sum = paymentSummary(entries, deal.agreedPriceUsd, destinationDay(deal.destinationId));
  const snags = handoverProgress(entries);

  const save = () =>
    guard(async () => {
      const { amount, ...input } = form;
      await addDealEntry(deal, { ...input, amountUsd: amount ? Number(amount) : undefined, url: input.url || undefined });
      setForm(blank(form.kind));
      await load();
    });

  const upload = (file: File | undefined) =>
    guard(async () => {
      if (!file) return;
      const problem = validateUpload('attachment', file, lang === 'ru');
      if (problem) throw new Error(problem);
      const done = await uploadFile('attachment', `deal_${deal.id}`, file);
      setForm((f) => ({ ...f, url: done.downloadUrl, title: f.title || file.name.slice(0, 120) }));
    });

  return (
    <div className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3">
      {error && <p role="alert" className="rounded bg-red-50 px-2 py-1 text-xs text-red-700">{error}</p>}
      {'saleCancelled' in deal && deal.saleCancelled === true && <p>{t('Договор расторгнут. Возврат подтверждён. График ниже приведён для справки.', 'Cancellation and refund confirmed. Historical schedule below.')}</p>}
      <p className="text-xs text-slate-600">
        {t('Оплачено', 'Paid')} {formatPrice(sum.paidUsd)} ({sum.paidPct}%) · {t('график', 'schedule')} {formatPrice(sum.scheduledUsd)}
        {deal.stage !== 'lost' && sum.overdue.length > 0 && <span className="ml-1 font-semibold text-amber-700">· {t(`просрочено: ${sum.overdue.length}`, `overdue: ${sum.overdue.length}`)}</span>}
        {snags.total > 0 && ` · ${t('замечания', 'snags')} ${snags.done}/${snags.total}`}
      </p>

      <ul className="divide-y divide-slate-200 text-sm">
        {sortEntries(entries, 'soonest').map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <span>
              <span className="mr-2 rounded bg-slate-200 px-1.5 py-0.5 text-xs font-semibold">{ENTRY_KIND_LABEL[e.kind][L]}</span>
              {e.date} · {e.title}{e.amountUsd ? ` · ${formatPrice(e.amountUsd)}` : ''}
              {e.status && <span className="ml-2 text-xs text-slate-500">{ENTRY_STATUS_LABEL[e.status][L]}</span>}
            </span>
            {readOnly ? null : e.kind === 'payment' && e.status === 'paid' ? (
              <span className="text-xs font-medium text-emerald-800">
                {t('Платёж подтверждён. Изменение и удаление недоступны.', 'Payment confirmed. Editing and deletion are disabled.')}
              </span>
            ) : (
              <span className="flex gap-1">
                {(e.kind === 'payment' || e.kind === 'handover') && (
                  <button
                    type="button"
                    disabled={busy}
                    className={`${btn} bg-emerald-50 py-1 text-xs text-emerald-800`}
                    onClick={() => guard(async () => {
                      if (e.kind === 'payment' && !(await askConfirm(t(
                        `Подтвердить получение ${e.amountUsd} USD за «${e.title}»? После подтверждения запись нельзя изменить или удалить.`,
                        `Confirm receipt of ${e.amountUsd} USD for “${e.title}”? The payment record cannot be edited or deleted after confirmation.`
                      )))) return;
                      const done = e.kind === 'payment' ? 'paid' : 'done';
                      const back = e.kind === 'payment' ? 'due' : 'open';
                      await setDealEntryStatus(e, e.status === done ? back : done);
                      await load();
                    })}
                  >
                    {e.status === 'done' ? t('Вернуть', 'Undo') : e.kind === 'payment' ? t('Подтвердить оплату', 'Mark paid') : t('Устранено', 'Mark fixed')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  className={`${btn} bg-red-50 py-1 text-xs text-red-700`}
                  onClick={async () => { if ((await askConfirm(t('Удалить запись? Покупатель её больше не увидит.', 'Delete this entry? The buyer will no longer see it.')))) void guard(async () => { await deleteDealEntry(e); await load(); }); }}
                >
                  {t('Удалить', 'Delete')}
                </button>
              </span>
            )}
          </li>
        ))}
        {entries.length === 0 && <li className="py-2 text-xs text-slate-500">{t('Записей пока нет. Покупатель увидит пустые вкладки с подсказками.', 'No entries yet. The buyer sees empty tabs with hints.')}</li>}
      </ul>

      {readOnly ? <p>{t('Сделка завершена. Записи доступны только для чтения.', 'Finalized deal. Entries are read-only.')}</p> : <>
      <div className="grid gap-2 sm:grid-cols-3">
        <select className={field} value={form.kind} onChange={(e) => setForm(blank(e.target.value as DealEntryKind))}>
          {ENTRY_KINDS.map((k) => (<option key={k} value={k}>{ENTRY_KIND_LABEL[k][L]}</option>))}
        </select>
        <input className={field} type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        {form.kind === 'payment' && <input className={field} type="number" min={0.01} step={0.01} placeholder={t('Сумма, USD', 'Amount, USD')} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />}
        <input className={`${field} sm:col-span-3`} placeholder={t('Название (EN)', 'Title (EN)')} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <input className={`${field} sm:col-span-3`} placeholder={t('Название (RU)', 'Title (RU)')} value={form.titleRu} onChange={(e) => setForm({ ...form, titleRu: e.target.value })} />
        {(form.kind === 'meeting' || form.kind === 'note' || form.kind === 'handover') && (
          <textarea className={`${field} sm:col-span-3`} rows={2} placeholder={t('Подробности (RU)', 'Details (RU)')} value={form.bodyRu} onChange={(e) => setForm({ ...form, bodyRu: e.target.value, body: form.body })} />
        )}
        {(form.kind === 'document' || form.kind === 'meeting') && (
          <>
            <input className={`${field} sm:col-span-2`} placeholder={form.kind === 'meeting' ? t('Ссылка на встречу (https://…)', 'Meeting link (https://…)') : t('Ссылка https://… или загрузите файл', 'https:// link or upload a file')} value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
            {form.kind === 'document' && <input className={field} type="file" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} />}
          </>
        )}
      </div>
      <button type="button" disabled={busy} className={`${btn} bg-slate-900 text-white`} onClick={save}>
        {t('Добавить в комнату сделки', 'Add to the deal room')}
      </button>
      </>}
    </div>
  );
}
