import {destinationDay} from '../domain/destinationClock';
import React, { useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import { createDirect } from '../services/directClient';
import { usePaymentPolicy } from '../services/paymentPolicy';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { usePaymentRails } from '../services/paymentRails';

type Props = {
  platformRoute?:boolean;
  source?: 'properties' | 'stays' | 'charters' | 'mobility';
  item?: { destinationId?:string; id: string; ownerId: string; approvalStatus?: string; managedByInHouseTeam?: boolean; managedByTeam?: boolean } | null;
  buyerId?: string;
  signedIn: boolean;
  onSignIn: () => void;
  unitId?: string;
  guestsCount?: number;
  date: string;
  quantity: number;
  durationUnit?: 'days' | 'months';
  amountUsd: number;
  notes?: string;
  deliveryPoint?: import('../domain/deliveryPoint').DeliveryPoint;
  invalid?: boolean;
  busy: boolean;
  draftAction?: React.ReactNode;
  children?: React.ReactNode;
};

// Unrelated workflows (viewings, tours, service tickets) keep their own controls.
export default function RentalCheckout(props: Props) {
  if (!props.source) return <>{props.children}</>;
  if (!props.item) return null;
  const id = JSON.stringify([props.source, props.item.id, props.item.ownerId, props.buyerId, props.date, props.unitId, props.durationUnit, props.quantity, props.guestsCount, props.amountUsd]);
  return <React.Fragment key={id}>
    <RecipientChoice {...props} source={props.source} item={props.item} />
  </React.Fragment>;
}

function RecipientChoice(props: Props & Required<Pick<Props, 'source'>> & {item: NonNullable<Props['item']>}) {
  const { source, item, buyerId, date, quantity, amountUsd, unitId, guestsCount, durationUnit = 'days' } = props;
  const { t } = useLanguage();
  const rails = usePaymentRails();
  const mode = usePaymentPolicy(source)(item);
  const internal = item.managedByInHouseTeam || item.managedByTeam;
  const platform = !!mode && (mode !== 'supplier' || internal) &&
    !!(rails.bankWire || rails.managerInvoice || rails.card);
  const supplier = !props.platformRoute && !!mode && mode !== 'platform' && !internal &&
    rails.directSupplier && item.approvalStatus === 'approved' && !!item.ownerId && item.ownerId !== buyerId;
  const [chooseSupplier, setChooseSupplier] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<{id: string; date: string; amount: number}>();
  const locked = useRef(false);
  const retry = useRef<{ key: string; id: string } | null>(null);
  const direct = supplier && (chooseSupplier || !platform);
  const notesTooLong = (props.notes?.trim().length ?? 0) > 1000;
  const invalid = props.invalid || notesTooLong || !Number.isSafeInteger(quantity) || quantity < 1 ||
    !(Number.isSafeInteger(amountUsd) || (source==='properties' && Number.isFinite(amountUsd)&& Math.round(amountUsd*100)/100===amountUsd)) || (source==="properties"?amountUsd<=0:amountUsd<1) || !date || date < destinationDay(item.destinationId);
  const busy = props.busy || sending;

  async function submit() {
    if (!direct || invalid || locked.current || busy || receipt) return;
    if (!props.signedIn) return props.onSignIn();
    if (!buyerId) return;
    locked.current = true;
    setSending(true);
    setError('');
    try {
      const key = JSON.stringify(['rental', buyerId, source, item.id, unitId, guestsCount, date, quantity, durationUnit, amountUsd]);
      let requestId = retry.current?.key === key ? retry.current.id : crypto.randomUUID();
      try {
        requestId = sessionStorage.getItem(key) || requestId;
        sessionStorage.setItem(key, requestId);
      } catch { /* Keep the retry ID in memory when storage is disabled. */ }
      retry.current = { key, id: requestId };
      const result = await createDirect({
        source, listingId: item.id, requestId, unitId, guestsCount, quantity, durationUnit, date, amountUsd,
        notes: props.notes?.trim(),
        ...(props.deliveryPoint ? {deliveryPoint:props.deliveryPoint} : {}),
      });
      if (!result.id) throw Error();
      setReceipt({id: result.id, date, amount: amountUsd});
      window.dispatchEvent(new Event('direct-orders-changed'));
      try { sessionStorage.removeItem(key); } catch { /* Storage disabled. */ }
    } catch {
      setError(t('Не удалось подтвердить заявку. Проверьте заказы в профиле. Если заявки нет, уточните цену и доступность перед повторной отправкой.',
        'Request unconfirmed. Check your profile orders, availability and price before retrying.'));
      locked.current = false;
    } finally {
      setSending(false);
    }
  }

  if (receipt) return <p role="status" className="break-all rounded-card bg-brand-50 p-4 text-ink">
    {t('Заявка отправлена поставщику. Следить за её статусом можно в профиле. Номер заявки', 'Request registered. Check your profile for acceptance. Order')} {receipt.id}<br />{receipt.date} · {receipt.amount} USD
  </p>;
  // Saving a selection does not reserve inventory or authorize a payment.
  const draft = mode && (mode !== 'supplier' || internal) && !direct && props.draftAction;
  if (!platform && !supplier) return <>
    {draft}
    <div className="space-y-2 rounded-card bg-brand-50 p-4 text-sm text-ink">
      <p role="status">{mode ? t('Забронировать на сайте сейчас нельзя. Напишите нам, и мы проверим даты и примем бронь.', 'Online booking is unavailable right now. Message us and we will check the dates and take your booking.')
        : t('Загружаем способы оплаты…', 'Loading payment options…')} {draft && t('Корзина не резервирует даты.', 'Dates are not reserved by adding to the basket.')}</p>
      {mode && <a className="inline-flex min-h-11 items-center rounded-ctl bg-brand px-4 font-semibold text-white" target="_blank" rel="noopener noreferrer"
        href={buildAdminWhatsAppUrl(
          source === 'charters'
            ? t(`Здравствуйте. Хочу забронировать яхту на ${props.date}. Позиция ${item.id}.`, `Hello. I would like to book a yacht for ${props.date}. Listing ${item.id}.`)
            : source === 'mobility'
              ? t(`Здравствуйте. Хочу арендовать транспорт с ${props.date}. Позиция ${item.id}.`, `Hello. I would like to book a vehicle from ${props.date}. Listing ${item.id}.`)
              : t(`Здравствуйте. Хочу забронировать жильё с ${props.date}. Объект ${item.id}.`, `Hello. I would like to book a stay from ${props.date}. Listing ${item.id}.`)
        )}>
        {t('Забронировать в WhatsApp', 'Book on WhatsApp')}</a>}
    </div>
  </>;
  return <>
    {supplier && <div className="flex flex-wrap gap-1 rounded-card bg-mist p-1 text-sm font-medium">
      {platform && <button type="button" aria-pressed={!direct} disabled={busy}
        className="flex-1 rounded-ctl border border-transparent p-3 text-muted aria-pressed:border-line aria-pressed:bg-white aria-pressed:text-brand aria-pressed:font-bold"
        onClick={() => setChooseSupplier(false)}>{t('Оплата платформе', 'Pay the platform')}</button>}
      <button type="button" aria-pressed={direct} disabled={busy || !platform}
        className="flex-1 rounded-ctl border border-transparent p-3 text-muted aria-pressed:border-line aria-pressed:bg-white aria-pressed:text-brand aria-pressed:font-bold"
        onClick={() => setChooseSupplier(true)}>{t('Оплата поставщику', 'Pay the supplier')}</button>
    </div>}
    {draft}
    {direct ? <div className="space-y-3 rounded-card bg-brand-50 p-4 text-sm text-ink">
      <strong>{t('К оплате поставщику без промокода', 'Supplier total without a promo code')} · {invalid ? '—' : amountUsd} USD</strong>
      {rails.demo && <p>{t('Тестовый режим. Не переводите деньги.', 'Demo mode. Do not send money.')}</p>}
      <p>{t('Когда поставщик примет заявку, он укажет сумму возвратного залога, если залог нужен. В цену аренды залог не входит. Сначала согласуйте сумму в профиле, затем заплатите напрямую поставщику. Платформа деньги не принимает.',
        'At acceptance the supplier may specify a refundable deposit in addition to the price. Agree to it in your profile before paying the supplier. The platform does not collect payment.')}</p>
      {notesTooLong && <p role="alert">{t('Сократите текст до 1 000 символов вместе с адресом.', 'Shorten the address and notes to 1,000 characters.')}</p>}
      {invalid && !notesTooLong && <p role="alert">{t('Проверьте дату, количество и доступность.', 'Check date, quantity and availability.')}</p>}
      {(source === 'charters' || source === 'mobility') && <p>{t('Заявку поставщику оформляйте отдельно от брони жилья.', 'Direct orders are separate from accommodation bookings.')}</p>}
      {props.signedIn && !buyerId && <p role="status">{t('Загружаем профиль…', 'Waiting for profile.')}</p>}
      {error && <p role="alert">{error}</p>}
      <button type="button" disabled={invalid || busy || (props.signedIn && !buyerId)} onClick={() => void submit()}
        className="w-full rounded-ctl bg-brand-hover p-3 font-semibold text-white disabled:opacity-50">
        {sending ? t('Отправляем…', 'Sending…') : props.signedIn ? t('Отправить заявку поставщику', 'Request from supplier') : t('Войти и отправить заявку', 'Sign in to request')}
      </button>
    </div> : props.children}
  </>;
}
