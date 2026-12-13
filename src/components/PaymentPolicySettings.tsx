import React, { useEffect, useRef, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
import { usePaymentRails } from '../services/paymentRails';
import { policyRef, readMode, updatePaymentPolicy, type Source, type Recipient } from '../services/paymentPolicy';

const sourceNames: Record<Source, [string, string]> = {
  serviceProviders: ['Услуги поставщиков', 'Provider services'],
  catalogOfferings: ['Услуги из каталога', 'Catalog services'],
  properties: ['Аренда жилья в комплексах', 'Property project rentals'],
  stays: ['Отдельные объявления об аренде', 'Standalone stays'],
  charters: ['Аренда автомобилей и яхт', 'Car and yacht charters'],
  mobility: ['Транспорт из каталога', 'Catalog transport'],
};
const sources = Object.keys(sourceNames) as Source[];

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
    both: t('Клиент выбирает, кому платить', 'Customer chooses either option'),
    supplier: t('Только поставщик', 'Supplier only'),
    platform: t('Только платформа', 'Platform only'),
  };
  const group = t(...sourceNames[source]);
  const title = item ? `${group} · ${item.title} · ${item.id}` : group;

  useEffect(() => {
    setReadState('loading');
    return onSnapshot(policyRef(db,source,item), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) {
        setReadState('offline');
        return;
      }
      const value = readMode(snapshot.data(), item, source);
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
      <legend className="max-w-full break-words px-1 font-semibold">{title}</legend>
      {readState === 'loading' && <p role="status">{t('Загрузка…', 'Loading…')}</p>}
      {readState === 'offline' && !saving && (
        <p role="status">{t('Проверяем настройки. Пока их нельзя изменить.',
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
            {t('Настройка изменилась. Нажмите «Сбросить выбор» и проверьте, кто сейчас принимает оплату.',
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
        {t('Не удалось подтвердить сохранение. Проверьте подключение к интернету и выбранного получателя оплаты.',
          'Save not confirmed. Check the connection and current selection.')}
      </p>}
    </fieldset>
  );
}

export default function PaymentPolicySettings({listings}: {listings: Listing[]}) {
  const [selection,setSelection] = useState('');
  const [query,setQuery] = useState('');
  const [group, setGroup] = useState('');
  const term = query.trim().toLowerCase();
  const key = (row:Listing) => JSON.stringify([row.source,row.id,row.ownerId]);
  const matches = listings.filter(row => row.ownerId && (!group || row.source === group)
    && (row.title + ' ' + row.id).toLowerCase().includes(term));
  const selected = matches.find(row => key(row) === selection);
  const { t } = useLanguage();
  const { directSupplier } = usePaymentRails();
  return (
    <section aria-labelledby="payment-policy-heading" className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-900">
      <h3 id="payment-policy-heading" className="text-base font-semibold">{t('Получатель оплаты', 'Payment recipient')}</h3>
      <p className="text-slate-600">
        {t('Настройки действуют только для новых заказов и бронирований. Условия уже оформленных заказов, броней и счетов сохранятся. За услуги нашей команды оплату принимает платформа.',
          'Rules apply to new orders and bookings. Existing orders, bookings and invoices stay unchanged. In-house services use platform payments.')}
      </p>
      <p className="text-slate-600">
        {t('По умолчанию оплату за аренду жилья, автомобилей, яхт и другого транспорта из каталога принимает платформа. Если клиент платит напрямую, поставщик при принятии заявки согласует с ним возвратный залог. Залог не списывается автоматически.',
          'The platform receives payment by default for rentals, stays, charters and catalog transport. For direct bookings, the supplier agrees the refundable deposit with the customer when accepting the request. The deposit is never charged automatically.')}
      </p>
      {!directSupplier && <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-950">
        {t('Прямая оплата недоступна или её ещё не проверили. Если она отключена, в режиме «Только поставщик» клиенты не смогут оформить заказ или бронь.',
          'Direct payments are unavailable or still being checked. When disabled, supplier-only mode blocks new orders and bookings.')}
      </p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {sources.map(source => (
          <div key={source} className="min-w-0">
            <RecipientEditor direct={!!directSupplier} source={source} />
          </div>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer font-semibold">{t('Правило для отдельного предложения','Individual listing setting')}</summary>
        <p className="my-2">{t('Отдельная настройка для предложения имеет приоритет. Чтобы её отменить, выберите «По общему правилу».',
          'This setting takes priority. Choose “Use group setting” to reset it.')}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="min-w-0">{t('Раздел', 'Category')}
            <select className="mt-1 block w-full rounded-lg border bg-white p-2" value={group}
              onChange={e => { setGroup(e.target.value); setSelection(''); }}>
              <option value="">{t('Все разделы', 'All categories')}</option>
              {sources.map(source => <option key={source} value={source}>{t(...sourceNames[source])}</option>)}
            </select>
          </label>
          <label className="min-w-0">{t('Поиск по названию или ID','Search by name or ID')}
            <input type="search" className="mt-1 block w-full rounded-lg border p-2" value={query}
              onChange={e=>{setQuery(e.target.value);setSelection('');}} />
          </label>
        </div>
        <select className="w-full my-2 border rounded-lg p-2" aria-label={t('Предложение','Listing')}
          value={selected ? selection : ''} onChange={e=>setSelection(e.target.value)}>
          <option value="">{matches.length ? t('Выберите предложение','Choose a listing') : t('Нет совпадений','No matches')}</option>
          {matches.map(row=><option key={key(row)} value={key(row)}>
            {t(...sourceNames[row.source])} · {row.title} · {row.id}
          </option>)}
        </select>
        {selected && <div key={selection}><RecipientEditor item={selected} source={selected.source} direct={!!directSupplier} /></div>}
      </details>
    </section>
  );
}
