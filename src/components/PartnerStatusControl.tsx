import React, { useState } from 'react';
import { reviewRevision } from '../domain/partnerQueue';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';
import type { PartnerAccount } from '../types';
import { askConfirm } from './ConfirmDialog';

type Entry = { id: string; status: string; reason: string; at: string; actor: string };
type Listing = { key: string; title: string; partnerId?: string; ownerId?: string };

export function PartnerStatusControl({ account, disabled, listings }: {
  key?: string;
  account: PartnerAccount;
  disabled: boolean;
  listings: Listing[];
}) {
  const { t } = useLanguage();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState<Entry[]>();
  const suspended = account.status === 'suspended';
  const action = suspended ? 'reactivate' : 'suspend';
  const label = suspended ? t('Возобновить приём заявок', 'Resume new requests')
    : t('Приостановить приём заявок', 'Pause new requests');
  const linked = listings.filter(item => item.partnerId === account.id && item.ownerId === account.userId);
  const exceptions = listings.filter(item => !item.partnerId || item.ownerId !== account.userId);

  async function submit(history: boolean) {
    if (busy || disabled || (!history && !reason.trim())) return;
    setBusy(true);
    setError('');
    try {
      if (!history && !await askConfirm(
        label + '?\n' + account.companyName + ' · ' + account.destinationId + '\n' +
        account.id + '\n' + reason.trim() + '\n' +
        t('Существующие заказы останутся без изменений.', 'Existing orders stay unchanged.')
      )) return;
      const result = await fetch('/api/admin/partner-status', {
        method: 'POST',
        headers: { ...await authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId: account.id,
          ...(history ? { action: 'history' } : { action, reason: reason.trim(), expectedRevision: reviewRevision(account) }),
        }),
      });
      if (result.status === 409) {
        setError(t('Договор изменился. Обновите данные и проверьте статус.', 'Agreement changed. Refresh and check its status.'));
      } else if (!result.ok) {
        throw Error('unconfirmed');
      } else if (history) {
        setEntries((await result.json()).entries);
      } else {
        setReason('');
        setEntries(undefined);
      }
    } catch {
      setError(t('Не удалось подтвердить операцию. Проверьте доступ и обновите данные.', 'Could not confirm the action. Check access and refresh.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="rounded-xl border border-line bg-white px-3 text-sm" open={suspended || undefined}>
      <summary className="flex min-h-11 items-center gap-2 cursor-pointer font-semibold">
        {suspended ? t('Приём заявок приостановлен', 'New requests paused') : t('Приостановка и история', 'Pause and history')}
        <span className="font-normal text-muted">· {t('По договору', 'Linked')} {linked.length}</span>
      </summary>
      <div className="space-y-3 pb-3 break-words">
        <p className="font-mono text-xs">{account.id}</p>
        <p>{t('Пауза блокирует новые заявки, бронирования и публикацию по этому договору. Карточки остаются в каталоге. Действующие заказы и другие договоры не меняются.',
          'Pausing blocks new requests, bookings and publication under this agreement. Listings stay visible. Existing orders and other agreements are unchanged.')}</p>
        {linked.length > 0 && <ul className="max-h-36 overflow-auto text-xs">
          {linked.map(item => <li key={item.key}>{item.title} · {item.key}</li>)}
        </ul>}
        {exceptions.length > 0 && <details className="text-amber-900">
          <summary className="cursor-pointer">{t('Проверить отдельно', 'Review separately')} · {exceptions.length}</summary>
          <ul className="max-h-36 overflow-auto text-xs">
            {exceptions.map(item => <li key={item.key}>
              {item.title} · {item.key} · {item.partnerId
                ? t('Владелец не совпадает', 'Owner mismatch')
                : t('Без привязки. Пауза не действует.', 'Unlinked. Unaffected by pause.')}
            </li>)}
          </ul>
        </details>}
        <label className="block">
          {t('Причина для журнала администраторов', 'Reason for the private admin log')}
          <textarea className="mt-1 block w-full rounded-lg border p-2" maxLength={1000}
            disabled={disabled || busy} value={reason} onChange={event => setReason(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50"
            disabled={disabled || busy || !reason.trim()} onClick={() => void submit(false)}>{label}</button>
          <button type="button" className="min-h-11 underline" disabled={disabled || busy} onClick={() => void submit(true)}>
            {t('Последние 20 изменений', 'Last 20 changes')}
          </button>
        </div>
        {error && <p role="alert" className="text-danger">{error}</p>}
        {entries && (entries.length ? <ol className="space-y-2">
          {entries.map(entry => <li key={entry.id} className="rounded-lg bg-mist p-2">
            <p className="text-xs">{new Date(entry.at).toLocaleString()} · {entry.actor} · {entry.status === 'suspended'
              ? t('Приостановлено', 'Paused') : t('Возобновлено', 'Resumed')}</p>
            <p>{entry.reason}</p>
          </li>)}
        </ol> : <p>{t('Изменений пока нет.', 'No changes yet.')}</p>)}
      </div>
    </details>
  );
}
