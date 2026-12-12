import React, { useEffect, useRef, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
import { usePaymentRails } from '../services/paymentRails';
import { policyRef, readMode, updatePaymentPolicy, type Source, type Recipient } from '../services/paymentPolicy';

type Listing = { source: Source; id: string; ownerId: string; title: string };
type Selection = { previous: Recipient; next: Recipient };

function RecipientEditor({ source, direct, item }: { source: Source; direct: boolean; item?: Listing }) {
  const { t } = useLanguage();
  const [current, setCurrent] = useState<Recipient>();
  const [draft, setDraft] = useState<Selection | null>(null);
  const [readState, setReadState] = useState<'loading' | 'offline' | 'error' | 'ready'>('loading');
  const [writeState, setWriteState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [retry, setRetry] = useState(0);
  const lock = useRef(false);
  const labels: Record<Recipient, string> = {
    inherit: t('По общему правилу', 'Use group setting'),
    both: t('Оба варианта на выбор клиента', 'Customer chooses either option'),
    supplier: t('Только поставщик', 'Supplier only'),
    platform: t('Только платформа', 'Platform only'),
  };
  const title = item ? item.title : source === 'serviceProviders'
    ? t('Услуги поставщиков', 'Provider services')
    : t('Предложения каталога', 'Catalog offerings');

  useEffect(() => {
    setReadState('loading');
    return onSnapshot(policyRef(db,source,item), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        setReadState('offline');
        return;
      }
      const value = readMode(snapshot.data(),item);
      if (!value) {
        setReadState('error');
        return;
      }
      setCurrent(value);
      setReadState('ready');
      if (!lock.current) setWriteState('idle');
    }, () => setReadState('error'));
  }, [source, retry, item?.id, item?.ownerId]);

  const saving = writeState === 'saving';
  const conflict = !!draft && draft.previous !== current && !saving;
  async function save() {
    if ((!direct && draft?.next === 'supplier') || lock.current || readState !== 'ready' || !draft || draft.previous !== current || draft.next === current) return;
    lock.current = true;
    setWriteState('saving');
    try {
      await updatePaymentPolicy(db, source, draft.next, draft.previous, item);
      setDraft(null);
      setWriteState('saved');
    } catch {
      setWriteState('error');
    } finally {
      lock.current = false;
    }
  }

  return (
    <fieldset className="min-w-0 rounded-xl border border-slate-200 p-4 space-y-3">
      <legend className="px-1 font-semibold">{title}</legend>
      {readState === 'loading' && <p role="status">{t('Загрузка…', 'Loading…')}</p>}
      {readState === 'offline' && !saving && (
        <p role="status">{t('Ждём подтверждения сервера. Редактирование приостановлено.',
          'Waiting for the server. Editing is paused.')}</p>
      )}
      {readState === 'error' && (
        <div role="alert" className="space-y-2">
          <p>{t('Не удалось проверить настройку.', 'Unable to verify the setting.')}</p>
          <button type="button" onClick={() => setRetry(n => n + 1)} className="underline text-teal-900">
            {t('Повторить', 'Retry')}
          </button>
        </div>
      )}
      {readState === 'ready' && current && (
        <>
          <p>{t('Сейчас', 'Current selection')} — <strong>{labels[current]}</strong></p>
          <label className="block">
            {t('Кто принимает оплату', 'Payment recipient')}
            <select className="mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2.5"
              disabled={saving || conflict} value={draft?.next ?? current}
              onChange={e => {
                const next = e.target.value as Recipient;
                setDraft(next === current ? null : { previous: current, next });
                setWriteState('idle');
              }}>
              {Object.entries(labels).filter(([value]) => item || value !== 'inherit').map(([value, label]) => <option key={value} value={value} disabled={!direct && value === 'supplier'}>{label}</option>)}
            </select>
          </label>
          {conflict && <p role="alert" className="text-amber-900">
            {t('Настройка уже изменена. Сбросьте выбор и проверьте текущее значение.',
              'The setting changed elsewhere. Reset your selection and check the current value.')}
          </p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!draft || conflict || saving || (!direct && draft.next === 'supplier')} onClick={() => void save()}
              className="rounded-lg bg-teal-900 px-4 py-2.5 font-semibold text-white disabled:opacity-50">
              {t('Сохранить', 'Save')}
            </button>
            {draft && <button type="button" disabled={saving} onClick={() => { setDraft(null); setWriteState('idle'); }}
              className="rounded-lg border border-slate-300 px-4 py-2.5">
              {t('Сбросить выбор', 'Reset selection')}
            </button>}
          </div>
        </>
      )}
      {saving && <p role="status">{t('Сохранение…', 'Saving…')}</p>}
      {writeState === 'saved' && <p role="status">{t('Настройка сохранена.', 'Setting saved.')}</p>}
      {writeState === 'error' && !conflict && <p role="alert" className="text-red-800">
        {t('Сохранение не подтверждено. Проверьте подключение и текущий выбор.',
          'Save not confirmed. Check the connection and current selection.')}
      </p>}
    </fieldset>
  );
}

export default function PaymentPolicySettings({listings}: {listings: Listing[]}) {
  const [selection,setSelection] = useState('');
  const [query,setQuery] = useState('');
  const key = (row:Listing) => JSON.stringify([row.source,row.id,row.ownerId]);
  const selected = listings.find(row => key(row) === selection);
  const matches = listings.filter(row => (row.title+' '+row.id).toLowerCase().includes(query.trim().toLowerCase()));
  const { t } = useLanguage();
  const { directSupplier } = usePaymentRails();
  return (
    <section aria-labelledby="payment-policy-heading" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900">
      <h3 id="payment-policy-heading" className="text-base font-semibold">{t('Получатель оплаты', 'Payment recipient')}</h3>
      <p className="text-slate-600">
        {t('Только для новых заказов услуг сторонних поставщиков. Услуги собственной команды всегда оплачиваются через платформу. Бронирования, транспорт, существующие заказы и счета не меняются.',
          'Only new third-party service orders are affected. In-house services always use platform payments. Bookings, transport, existing orders and invoices stay unchanged.')}
      </p>
      {!directSupplier && <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-950">
        {t('Прямая оплата недоступна или ещё не проверена. Если она отключена, режим «Только поставщик» блокирует новые заказы этих услуг.',
          'Direct payments are unavailable or still being checked. When disabled, supplier-only mode blocks new orders for these services.')}
      </p>}
      <div className="grid gap-3 lg:grid-cols-2">
        <RecipientEditor direct={!!directSupplier} source="serviceProviders" />
        <RecipientEditor direct={!!directSupplier} source="catalogOfferings" />
      </div>
      <details>
        <summary className="cursor-pointer font-semibold">{t('Настройка отдельной услуги','Individual service setting')}</summary>
        <p className="my-2">{t('Индивидуальное правило важнее общего. Для сброса выберите «По общему правилу».',
          'This setting takes priority. Choose “Use group setting” to reset it.')}</p>
        <input type="search" aria-label={t('Поиск услуги','Search services')} placeholder={t('Название или ID','Name or ID')}
          className="w-full border rounded-lg p-2" value={query}
          onChange={e=>{setQuery(e.target.value);setSelection('');}} />
        <select className="w-full my-2 border rounded-lg p-2" aria-label={t('Услуга','Service')}
          value={selected ? selection : ''} onChange={e=>setSelection(e.target.value)}>
          <option value="">{matches.length ? t('Выберите услугу','Choose a service') : t('Нет совпадений','No matches')}</option>
          {matches.map(row=><option key={key(row)} value={key(row)}>
            {row.source==='serviceProviders' ? t('Поставщик','Provider') : t('Каталог','Catalog')} · {row.title} · {row.id}
          </option>)}
        </select>
        {selected && <div key={selection}><RecipientEditor item={selected} source={selected.source} direct={!!directSupplier} /></div>}
      </details>
    </section>
  );
}
