import {BookingDate} from './RequestFields'
import {AddressPresets} from './BangGuide';
import DeliveryPointPicker from './DeliveryPointPicker';
import type { DeliveryPoint } from '../domain/deliveryPoint';
import SupplierPreferences from './SupplierPreferences';
import {invalidServiceTime,emptyPreferences, supplierNotes, type Fulfilment} from '../domain/serviceFulfilment';
import {destinationDay} from '../domain/destinationClock';
import { useListingClosed } from '../services/useListingClosed';
import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { DirectInput } from '../domain/direct';
import { useLanguage } from '../i18n';
import { createDirect } from '../services/directClient';

export interface DirectServiceSelection {
  source: DirectInput['source'];
  listingId: string;
  title: string;
  unit: string;
  unitPrice: number;
  limit: number;
  terms:string;
  initialDate:string;
}

interface Props {
  destinationId?: string;
  kind?: Fulfilment;
  selection: DirectServiceSelection;
  buyerId: string;
  demo: boolean;
  onClose: () => void;
  onGoToMyHub?: () => void;
}



export function DirectServiceOrderForm({ destinationId, kind='service', selection, buyerId, demo, onClose, onGoToMyHub }: Props) {
  const { t } = useLanguage();
  const { source, listingId, title, unitPrice, unit } = selection;
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const [date, setDate] = useState(selection.initialDate);
  const closed = useListingClosed(listingId, date);
  const [notes, setNotes] = useState('');
  const [point,setPoint]=useState<DeliveryPoint>();
  const [address,setAddress]=useState('');
  const [preferences,setPreferences]=useState<typeof emptyPreferences>({...emptyPreferences,substitution:'contact'});
  const {text,tooLong}=supplierNotes(kind==='service'?'delivery':kind,destinationId,'',preferences,notes,t);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [order, setOrder] = useState<{ id: string; duplicate: boolean } | null>(null);
  const [count, setCount] = useState('1');
  const quantity = Number(count);
  const amountUsd = Math.round(unitPrice * quantity);
  const priced = Number.isSafeInteger(quantity) &&
    quantity >= 1 &&
    quantity <= selection.limit &&
    Number.isSafeInteger(amountUsd) &&
    amountUsd > 0;
  const pastTime=!!date&&invalidServiceTime(date,preferences.time,destinationId);
  const valid = !pastTime && priced && !tooLong &&
    (!address.trim() || address.trim().length >= 3) &&
    (kind !== 'flowers' || !!point || !!address.trim());

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (closed || lock.current || order) return;
    if (!date || date < destinationDay(destinationId) || invalidServiceTime(date,preferences.time,destinationId) || !valid) {
      setError(t('Проверьте дату и стоимость.', 'Check the date and price.'));
      return;
    }
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      // Keep only an opaque retry token, never a customer's notes or contact details.
      const key = JSON.stringify(['direct-order', buyerId, source, listingId, date, quantity, amountUsd]);
      let requestId = retry.current?.key === key ? retry.current.id : crypto.randomUUID();
      try {
        requestId = sessionStorage.getItem(key) || requestId;
        sessionStorage.setItem(key, requestId);
      } catch {
        /* The in-memory token still covers retries when storage is unavailable. */
      }
      retry.current = { key, id: requestId };
      const result = await createDirect({
        requestId,
        source,
        listingId,
        date,
        quantity,
        amountUsd,
        notes: text,
        ...(address.trim() ? {deliveryAddress: address.trim()} : {}),
        ...(point ? {deliveryPoint: point} : {}),
      });
      if (!result?.id) throw new Error('Missing order ID');
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* Storage may be disabled. */
      }
      setOrder(result);
      window.dispatchEvent(new Event('direct-orders-changed'));
    } catch (reason) {
      if (reason instanceof Error && ['401', '403'].includes(reason.message)) {
        setError(
          t('Проверьте вход и право на оформление заявки.', 'Check your sign-in and ordering permissions.'),
        );
      } else
        setError(
          t(
            'Статус заявки неизвестен. Проверьте заказы в профиле перед повторной попыткой. Если заявки нет, проверьте дату и актуальную цену.',
            'Request status unknown. Check orders in your profile before retrying. If no order appears, verify the date and current price.',
          ),
        );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="direct-service-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!lock.current) onClose();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] order-sheet max-h-[90dvh] overflow-y-auto rounded-2xl p-5 text-sm text-ink shadow-2xl backdrop:bg-black/50"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id="direct-service-title" className="font-semibold text-base">
          {t('Оплата поставщику', 'Pay supplier directly')}
        </h2>
        <button type="button" disabled={busy} onClick={onClose} aria-label={t('Закрыть', 'Close')} className="p-2">
          <X size={18} />
        </button>
      </header>
      <div className="my-3 rounded-xl bg-mist p-3 break-words">
        <h3>{title}</h3>
        <p>
          {unitPrice.toFixed(2)} USD {unit}
        </p>
        <strong aria-live="polite">
          {t('Итого', 'Total')} {priced ? amountUsd + ' USD' : '—'}
        </strong>
      </div>
      {demo && (
        <p role="alert" className="mb-3 font-medium">
          {t('Тестовый режим. Не вносите деньги.', 'Test mode. Do not send money.')}
        </p>
      )}
      {order ? (
        <div role="status" className="space-y-2">
          <h3 className="font-semibold">
            {order.duplicate
              ? t('Эта заявка уже зарегистрирована', 'This request is already registered')
              : t('Заявка отправлена', 'Request submitted')}
          </h3>
          <code className="block break-all select-all">{order.id}</code>
          <p>
            {t(
              'Статус заявки доступен в профиле. До подтверждения поставщика ничего не оплачивайте.',
              'Check your order in your profile. Wait for supplier acceptance before paying.',
            )}
          </p>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="min-w-0 space-y-3">
            <p>
              {t(
                'После подтверждения заявки согласуйте оплату с поставщиком напрямую. Платформа не принимает и не удерживает деньги по этой заявке.',
                'After acceptance, arrange payment with the supplier directly. The platform does not collect or hold funds for this request.',
              )}
            </p>
            <label className="block">
              {closed && <span role="alert" className="block text-red-700">{t('Дата недоступна. Выберите другую.', 'Date unavailable. Choose another date.')}</span>}
              {t('Дата услуги', 'Service date')}
              <BookingDate
                required
                type="date"
                min={destinationDay(destinationId)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 block w-full min-w-0 rounded-xl border border-gray-300 p-3"
              />
            </label>
            <label className="block">
              {t('Количество', 'Quantity')} (1–{selection.limit})
              <input
                required
                type="number"
                min={1}
                max={selection.limit}
                step={1}
                value={count}
                onChange={(e) => setCount(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-gray-300 p-3"
              />
            </label>
            <AddressPresets destinationId={destinationId} onChoose={(address,point)=>{setAddress(address);setPoint(point)}}/>
            <label className="block">
              {kind==='flowers'?t('Адрес доставки','Delivery address'):kind==='vehicle'?t('Место получения','Pickup location'):t('Адрес оказания услуги','Service address')}
              <input type="text" maxLength={250} value={address} onChange={e=>{setAddress(e.target.value);setPoint(undefined)}} className="mt-1 block w-full rounded-xl border border-gray-300 p-3"/>
            </label>
            {kind==='flowers'&&<p>{t('Укажите адрес или точку на карте.', 'Enter an address or choose a map pin.')}</p>}
            {address.trim() && address.trim().length < 3 && <p role="alert">{t('Уточните адрес (минимум 3 символа).','Enter at least 3 characters for the address.')}</p>}
            <DeliveryPointPicker value={point} onChange={setPoint} destinationId={destinationId}/>
            <SupplierPreferences kind={kind==='service'?'delivery':kind} destinationId={destinationId} value={preferences} onChange={setPreferences}/>
            {pastTime && <p role="alert">{t('Выберите будущее время.','Choose a future local time.')}</p>}
            {tooLong && <p role="alert">{t('Сократите пожелания до 1000 символов.', 'Shorten the instructions to 1,000 characters.')}</p>}
            <label className="block">
              {t('Примечание для поставщика (по желанию)', 'Note for supplier (optional)')}
              <textarea
                rows={2}
                maxLength={1000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('Без платёжных данных и кодов доступа', 'Omit payment details and access codes')}
                className="mt-1 block w-full rounded-xl border border-gray-300 p-3"
              />
            </label>
            {error && (
              <p role="alert" className="text-[#A61B1B]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={closed || busy || !date || !valid}
              className="w-full rounded-xl bg-brand p-3 font-semibold text-white disabled:opacity-60"
            >
              {busy ? t('Отправляем…', 'Submitting…') : t('Отправить заявку', 'Submit request')}
            </button>
          </fieldset>
        </form>
      )}
      {(order || error) && onGoToMyHub && (
        <button
          type="button"
          className="mt-3 w-full rounded-xl border border-brand p-3 font-semibold text-brand"
          onClick={() => {
            onClose();
            onGoToMyHub();
          }}
        >
          {t('Мои заказы в профиле', 'My orders in profile')}
        </button>
      )}
    </dialog>
  );
}
