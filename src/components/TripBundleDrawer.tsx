import {areaLabel} from '../domain/areaNames';
import { marketLabel } from '../domain/marketCopy';
import {quoteOnlyService,serviceTerms} from '../domain/serviceCheckout';
import {CartConflict,syncCart} from '../cartSync';
import {charterGrossUsd} from '../domain/checkoutPrice';
import {destinationDay} from '../domain/destinationClock';
import {doc,getDocFromServer,writeBatch} from 'firebase/firestore';
import {db,auth} from '../firebase';
import {savedBundleItems} from '../services/bundleRecovery';
import {stageBundle} from '../domain/bundle';
import {settleWithLedger} from '../services/ledgerClient';
import { usePaymentPolicy } from '../services/paymentPolicy';
import { servicePaymentOptions } from './servicePaymentOptions';
import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  Compass,
  Home,
  Layers,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CatalogVertical, PaymentMethodId, PlatformPromotion } from '../types';
import { TripBundleDispatchHandlers, useTripBundle } from '../tripBundle';
import {
  CheckoutSettlementPanel,
  resolvePromoDiscountPct,
  verifyAndConfirmPayment,
} from './CheckoutSettlementPanel';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

interface TripBundleDrawerProps {
  destinationId: string;
  onOpenTrip: () => void;
  onCommitted: () => void;
  verticals: CatalogVertical[];
  isAuthenticated: boolean;
  customerEmail?: string;
  promotions: PlatformPromotion[];
  handlers: TripBundleDispatchHandlers;
  onRequireAuth: () => void;
  onGoToMyHub: () => void;
}

export default function TripBundleDrawer({
  destinationId, verticals, onCommitted, onOpenTrip,
  isAuthenticated,
  customerEmail,
  promotions,
  handlers,
  onRequireAuth,
  onGoToMyHub,
}: TripBundleDrawerProps) {
  const { t } = useLanguage();
  const { formatPrice, currency } = useCurrency();
  const {
    items,storage,
    drawerOpen,
    setDrawerOpen,
    removeItem,
    clearBundle,
    grossTotalUsd,
    bundleDiscountPct,
  } = useTripBundle();

  const providerPolicy = usePaymentPolicy('serviceProviders');
  const catalogPolicy = usePaymentPolicy('catalogOfferings');
  const forStays = usePaymentPolicy('stays');
  const forProperties = usePaymentPolicy('properties');
  const forCharters = usePaymentPolicy('charters');
  const forMobility = usePaymentPolicy('mobility');
  const blocked = items.filter(({payload}) => {
    switch(payload.kind) {
      case 'service': return quoteOnlyService(payload.provider) || !servicePaymentOptions(providerPolicy(payload.provider)).platform;
      case 'charter': return !servicePaymentOptions(forCharters(payload.charter)).platform;
      case 'stay': return !servicePaymentOptions(forStays(payload.stay)).platform;
      case 'complex_unit': return !servicePaymentOptions(forProperties(payload.complex),payload.complex.managedByTeam).platform;
      case 'offering': {
        const group = verticals.find(v => v.id === payload.offering.verticalId && v.isActive)?.group;
        if (!group || (group==='services' && quoteOnlyService(payload.offering))) return true;
        if (group !== 'services' && group !== 'mobility') return false;
        const policy = group === 'services' ? catalogPolicy : forMobility;
        return !servicePaymentOptions(policy(payload.offering),payload.offering.managedByInHouseTeam).platform;
      }
    }
  });
  const permitted = blocked.length === 0;
  const allowedRef = React.useRef(permitted);
  React.useLayoutEffect(() => { allowedRef.current = permitted; }, [permitted]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('manager_invoice');
  const [promoCode, setPromoCode] = useState('');
  const [promoPct, setPromoPct] = useState(0);
  const [ready,setReady]=useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<{
    receiptNumber: string;
    itemCount: number;
    netUsd: number;
    invoiceStatus: 'unpaid' | 'escrow' | 'review';
  } | null>(null);

  React.useEffect(() => { if (items.length) setReceiptInfo(null); }, [items]);
  const combinedDiscountPct = useMemo(() => {
    const manual = promoPct || resolvePromoDiscountPct(promoCode, promotions);
    return Math.min(40, bundleDiscountPct + manual);
  }, [bundleDiscountPct, promoPct, promoCode, promotions]);

  const effectiveDiscountUsd =
    combinedDiscountPct > 0
      ? Math.min(
          Math.round((grossTotalUsd * combinedDiscountPct) / 100),
          Math.max(0, grossTotalUsd - 1)
        )
      : 0;
  const netPayableUsd = Math.max(items.length > 0 ? 1 : 0, grossTotalUsd - effectiveDiscountUsd);

  const busy = React.useRef(false);
  const current = React.useRef(items);
  React.useLayoutEffect(()=>{current.current=items},[items]);
  const handleCheckoutBundle = async () => {
    if(busy.current)return;
    const uid=auth.currentUser?.uid;

    setErrorMsg(null);
    if (storage!=='ready'||!ready || !permitted || submitting || items.length === 0) return;
    if (!uid || !isAuthenticated) {
      onRequireAuth();
      return;
    }

    busy.current=true;
    setSubmitting(true);
    try {
      // A lost commit response or a second tab must not start another payment session.
      await syncCart(db,uid,items);
      const saved = await savedBundleItems(db, uid, items);
      if (!allowedRef.current || current.current !== items || auth.currentUser?.uid !== uid) {
        setErrorMsg(t('Корзина или условия изменились. Проверьте маршрут.', 'Basket or terms changed. Review your trip.'));
        return;
      }
      if (saved.size) {
        saved.forEach(removeItem);
        setErrorMsg(saved.size === items.length
          ? t('У этих позиций уже есть счета. Проверьте статус в личном кабинете. Повторно оформлять маршрут не нужно.',
              'Invoices already exist. Check their status in your account. Do not book again.')
          : t('Убрали позиции, по которым уже есть счета. Проверьте заказы в профиле и новую сумму перед оформлением остатка.',
              'Previously invoiced items removed. Check your orders and the revised total before booking the remaining items.'));
        return;
      }
      const verified = items.map(item=>({...item}));
      const valid = await Promise.all(items.map(async (item,index)=>{
        const p=item.payload;
        if(p.kind==='charter'){
          const c=p.charter;
          const live=(await getDocFromServer(doc(db,'charters',c.id))).data();
          if(!live)return false;
          verified[index].payload={...p,charter:{...live,id:c.id} as typeof c};
          return live.approvalStatus==='approved' && live.destinationId===destinationId &&
            live.ownerId===c.ownerId && live.category===c.category && live.capacity===c.capacity &&
            live.pricePerDay===c.pricePerDay && live.pricePerWeek===c.pricePerWeek &&
            item.pillar===(c.category==='car'?'services':'experiences') &&
            p.bookingDate>=destinationDay(destinationId) && charterGrossUsd(c,p.durationDays)===item.grossUsd;
        }
        if(p.kind==='service'){
          const live=(await getDocFromServer(doc(db,'serviceProviders',p.provider.id))).data();
          if(!live||quoteOnlyService(live)||live.approvalStatus!=='approved'||live.destinationId!==destinationId||
            item.pillar!=='services'||p.serviceDate<destinationDay(destinationId))return false;
          const provider={...live,id:p.provider.id} as typeof p.provider;
          if(serviceTerms(provider)!==serviceTerms(p.provider))return false;
          verified[index].payload={...p,provider};
          return true;
        }
        if(p.kind!=='offering') return true;
        const offer=p.offering;
        const live=(await getDocFromServer(doc(db,'catalogOfferings',offer.id))).data();
        const group=verticals.find(v=>v.id===offer.verticalId&&v.isActive)?.group;
        if(!live||!group||item.pillar!==(['services','mobility'].includes(group)?'services':'experiences'))return false;
        if(group==='services'&&(quoteOnlyService(live)||serviceTerms(live as typeof offer)!==serviceTerms(offer)))return false;
        verified[index].payload={...p,offering:{...live,id:offer.id} as typeof offer};
        return live.approvalStatus==='approved' && live.destinationId===destinationId &&
          live.ownerId===offer.ownerId && live.verticalId===offer.verticalId &&
          live.managedByInHouseTeam===offer.managedByInHouseTeam &&
          live.priceAmount===offer.priceAmount && live.pricingUnit===offer.pricingUnit &&
          live.capacity===offer.capacity && p.bookingDate>=destinationDay(destinationId) &&
          Math.round(live.priceAmount*p.participants)===item.grossUsd;
      }));
      if(valid.includes(false) || !allowedRef.current || current.current!==items || auth.currentUser?.uid!==uid){
        setErrorMsg(t('Изменились условия заказа. Удалите устаревшие позиции и выберите их заново.', 'Order details changed. Remove outdated items and select them again.'));
        return;
      }
      const effectiveCode =
        bundleDiscountPct > 0 && promoCode
          ? `BUNDLE5+${promoCode}`
          : promoCode || (bundleDiscountPct > 0 ? 'BUNDLE5' : undefined);

      const payment = await verifyAndConfirmPayment({
        grossAmountUsd: grossTotalUsd,
        paymentMethod,
        itemTitle: `One-Stop Trip Bundle (${items.length} items)`,
        promoCode: effectiveCode,
        promoDiscountPct: combinedDiscountPct,
        customerEmail,
        referenceType: 'trip_bundle_checkout',
      });

      if (!allowedRef.current || current.current!==items || auth.currentUser?.uid!==uid) {
        setErrorMsg(t('Условия оплаты изменились. Перед повторным оформлением проверьте заказы в профиле.', 'Payment terms changed. Check your orders in your profile.'));
        return;
      }
      const batch = writeBatch(db);
      await stageBundle(batch,uid,items,payment.discountUsd,async (index,bundleLine,itemDiscount)=>{
        const item=verified[index];
        const p = item.payload;
        if (p.kind === 'stay') {
          await handlers.onBookStay({
            stay: p.stay,
            durationMonths: p.durationMonths,
            checkInDate: p.checkInDate,
            notes: [p.notes, `Trip Bundle (${payment.receiptNumber})`].filter(Boolean).join(' · '),
            totalAmountOverride: item.grossUsd,
            ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
            ...(itemDiscount > 0 ? { discountAmount: itemDiscount } : {}),
            bundleLine,
            paymentMethod: payment.paymentMethod,
            paymentReference: payment.paymentReference,
            receiptNumber: payment.receiptNumber,
          });
        } else if (p.kind === 'complex_unit') {
          await handlers.onBookComplexUnit({
            complex: p.complex,
            unitName: p.unitName,
            durationCount: p.durationCount,
            durationUnit: p.durationUnit,
            unitRate: p.unitRate,
            totalAmountOverride: item.grossUsd,
            checkInDate: p.checkInDate,
            notes: [p.notes, `Trip Bundle (${payment.receiptNumber})`].filter(Boolean).join(' · '),
            ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
            ...(itemDiscount > 0 ? { promoDiscountAmount: itemDiscount } : {}),
            bundleLine,
            paymentMethod: payment.paymentMethod,
            paymentReference: payment.paymentReference,
            receiptNumber: payment.receiptNumber,
          });
        } else if (p.kind === 'offering') {
          await handlers.onBookOffering({
            offering: p.offering,
            deliveryPoint:p.deliveryPoint,
            bookingDate: p.bookingDate,
            participants: p.participants,
            optionLabel: p.optionLabel,
            optionPriceUsd: item.grossUsd,
            linkedBookingId: p.linkedBookingId,
            notes: [p.notes, p.pickupLocation ? `Pickup: ${p.pickupLocation}` : '', `Trip Bundle (${payment.receiptNumber})`]
              .filter(Boolean)
              .join(' · '),
            ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
            ...(itemDiscount > 0 ? { discountAmount: itemDiscount } : {}),
            bundleLine,
            paymentMethod: payment.paymentMethod,
            paymentReference: payment.paymentReference,
            receiptNumber: payment.receiptNumber,
          });
        } else if (p.kind === 'charter') {
          await handlers.onBookCharter({
            charter: p.charter,guestsCount:p.guestsCount,deliveryPoint:p.deliveryPoint,relatedBookingId:p.relatedBookingId,
            bookingDate: p.bookingDate,
            durationDays: p.durationDays,
            notes: [p.notes, `Trip Bundle (${payment.receiptNumber})`].filter(Boolean).join(' · '),
            ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
            ...(itemDiscount > 0 ? { discountAmount: itemDiscount } : {}),
            bundleLine,
            paymentMethod: payment.paymentMethod,
            paymentReference: payment.paymentReference,
            receiptNumber: payment.receiptNumber,
          });
        } else if (p.kind === 'service') {
          await handlers.onBookService({
            provider: p.provider,
            serviceDate: p.serviceDate,
            address: p.address,
            linkedBookingId: p.linkedBookingId,
            packageId: p.packageId,
            packageLabel: p.packageLabel,
            packagePriceUsd: item.grossUsd,
            notes: [p.notes, `Trip Bundle (${payment.receiptNumber})`].filter(Boolean).join(' · '),
            ...(payment.promoCode ? { promoCode: payment.promoCode } : {}),
            ...(itemDiscount > 0 ? { discountAmount: itemDiscount } : {}),
            bundleLine,
            paymentMethod: payment.paymentMethod,
            paymentReference: payment.paymentReference,
            receiptNumber: payment.receiptNumber,
          });
        }
      });
      if(!allowedRef.current || current.current!==items || auth.currentUser?.uid!==uid){
        setErrorMsg(t('Корзина или условия изменились. Проверьте маршрут.', 'Basket or terms changed. Review your trip.'));
        return;
      }
      await batch.commit();
      const bookedCount = items.length;
      items.forEach(item=>removeItem(item.id));
      onCommitted();
      const status=await settleWithLedger(payment.paymentReference).catch(()=>({state:'review'}));

      setReceiptInfo({
        receiptNumber: payment.receiptNumber,
        itemCount: bookedCount,
        netUsd: payment.netAmountUsd,
        invoiceStatus: status.state==='escrow'?'escrow':['awaiting_transfer','awaiting_payment'].includes(status.state)?'unpaid':'review',
      });
    } catch (err) {
      if(err instanceof CartConflict){
        setErrorMsg(t('Корзина изменилась на другом устройстве или истёк срок хранения. Обновите страницу.','Basket changed elsewhere or expired. Reload the page.'));
        return;
      }
      setErrorMsg(t('Не удалось подтвердить маршрут. Перед повтором проверьте счета в личном кабинете. Если заказ уже есть, не оформляйте его заново.', 'Unable to confirm trip. Check invoices before retrying. Do not rebook an existing order.'));
    } finally {
      busy.current=false;
      setSubmitting(false);
    }
  };

  const getPillarIcon = (pillar: string) => {
    if (pillar === 'stays') return Home;
    if (pillar === 'experiences') return Compass;
    return Briefcase;
  };

  const getPillarLabel = (pillar: string) => {
    if (pillar === 'stays') return marketLabel(t,'stays');
    if (pillar === 'experiences') return t('Впечатление / Яхта', 'Experience');
    return t('Услуга / Трансфер', 'Service / Auto');
  };

  return (
    <AnimatePresence>
      {drawerOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 bg-black/55 backdrop-blur-xs z-50 flex justify-end"
          onClick={() => setDrawerOpen(false)}
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            aria-label={t('Корзина', 'Basket')}
            className="trip-drawer w-full max-w-xl bg-mist text-ink h-full shadow-xl border-l border-ink/[0.1] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-white border-b border-line flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-card bg-brand text-white flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-panel text-ink">
                    {t('Корзина', 'Basket')}
                  </h2>
                  <p className="text-xs text-muted">
                    {!items.length ? t('Пока пусто','Nothing here yet') : t(
                      'Проверьте даты, состав заказа и способ расчёта',
                      'Review dates, items and payment method'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('Закрыть корзину', 'Close basket')}
                className="p-1.5 rounded-ctl text-muted hover:text-ink hover:bg-mist cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-5 text-sm">
              {errorMsg && (
                    <div role="alert" className="p-3 rounded-card bg-danger-50 border border-danger/30 text-danger text-xs">
                      {errorMsg}
                      <button type="button" className="underline block min-h-11" onClick={()=>{setDrawerOpen(false);onGoToMyHub()}}>{t('Проверить заказы','Check orders')}</button>
                    </div>
                  )}
              {storage==='conflict'&&<p role="alert">{t('Корзина изменилась на другом устройстве или истёк срок хранения. Оформление остановлено.', 'Basket changed elsewhere or expired. Checkout paused.')} <button type="button" className="underline" onClick={()=>window.location.reload()}>{t('Загрузить актуальную корзину','Reload basket')}</button></p>}
              {!!items.length&&<p className="text-xs text-muted">{t('Корзина и адрес доставки хранятся 30 дней после изменения.', 'Basket and delivery address expire 30 days after editing.')}</p>}
              {storage==='error'&&<p role="alert">{t('Не удалось синхронизировать корзину. Обновите страницу и проверьте заказы в профиле.','Basket sync failed. Reload and check existing orders before checkout.')}</p>}
              {storage==='saving'&&<p role="status">{t('Сохраняем корзину…','Saving basket…')}</p>}
              {receiptInfo ? (
                <div className="bg-white border border-confirmed/30 rounded-card p-6 text-center space-y-4">
                  <CheckCircle2 className="w-10 h-10 text-confirmed mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-card text-ink">
                      {receiptInfo.invoiceStatus === 'review'
                        ? t('Заказы сохранены. Проверяем счёт. Не оплачивайте повторно.', 'Orders saved. Invoice under review. Do not pay again.')
                        : receiptInfo.invoiceStatus === 'unpaid'
                        ? t('Счёт готов', 'Unified Bundle Invoice Ready')
                        : t('Оплата получена', 'Payment received')}
                    </h3>
                    <p className="text-muted">
                      {t(
                        `Позиций в заказе — ${receiptInfo.itemCount} · Квитанция ${receiptInfo.receiptNumber}`,
                        `${receiptInfo.itemCount} reservations synced · Receipt ${receiptInfo.receiptNumber}`
                      )}
                    </p>
                    <div className="font-mono font-bold text-base text-brand pt-1 tabular-nums">
                      {formatPrice(receiptInfo.netUsd)} {currency}
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptInfo(null);
                        setDrawerOpen(false);
                        onGoToMyHub();
                      }}
                      className="px-4 py-2.5 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold cursor-pointer"
                    >
                      {t('Открыть личный кабинет', 'Open My Abroad Hub')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptInfo(null);
                        setDrawerOpen(false);
                      }}
                      className="px-4 py-2.5 rounded-ctl bg-white border border-ink/[0.14] text-ink font-medium cursor-pointer"
                    >
                      {t('Продолжить выбор', 'Keep Exploring')}
                    </button>
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="space-y-3 rounded-card border border-line bg-white p-5">
                  <p>{t('Сюда попадают предложения, которые можно забронировать сразу. Остальное поручите консьержу в плане поездки.', 'Offers you can book right away appear here. Ask the concierge for the rest in your trip plan.')}</p>
                  <button type="button" className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover" onClick={onOpenTrip}>{t('Открыть план поездки', 'Open the trip plan')}</button>
                </div>
              ) : (
                <>
                  {/* Multi-Vertical Privilege Banner */}
                  <div
                    className={`rounded-card px-4 py-3 border flex items-center justify-between gap-3 ${
                      bundleDiscountPct > 0
                        ? 'bg-ochre-50 border-gold/45 text-ink'
                        : 'bg-white border-ink/[0.1] text-muted'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Sparkles
                        className={`w-4 h-4 shrink-0 ${
                          bundleDiscountPct > 0 ? 'text-ochre' : 'text-subtle'
                        }`}
                      />
                      <span className="leading-snug">
                        {bundleDiscountPct > 0
                          ? t(
                              `Вы выбрали услуги из нескольких разделов. Скидка 5% на весь заказ уже учтена.`,
                              `You chose offers from several sections. A 5% discount on the whole order is included.`
                            )
                          : t(
                              'Чтобы получить скидку 5% на весь маршрут, добавьте услугу из другого раздела. Например, аренду автомобиля или яхты.',
                              'Add an offer from another section, such as a car or a yacht, to get 5% off the whole order.'
                            )}
                      </span>
                    </div>
                  </div>

                  {/* Items List */}
                  <div className="space-y-2.5">
                    {items.map((item) => {
                      const PIcon = getPillarIcon(item.pillar);
                      return (
                        <div
                          key={item.id}
                          className="bg-white border border-line rounded-card p-3.5 flex items-start justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-ctl bg-mist border border-line flex items-center justify-center shrink-0 text-brand">
                              <PIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-xs font-semibold uppercase tracking-wider text-ochre">
                                {getPillarLabel(item.pillar)}
                              </div>
                              <div className="font-display font-bold text-sm text-ink truncate">
                                {item.title}
                              </div>
                              {item.subtitle && (
                                <div className="text-xs text-muted truncate">
                                  {item.subtitle}
                                </div>
                              )}
                              <div className="text-xs font-mono text-subtle">
                                {item.dateLabel}
                                {item.area ? ` · ${areaLabel(item.area, t)}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 space-y-1.5">
                            <div className="font-mono font-bold text-sm text-ink tabular-nums">
                              {formatPrice(item.grossUsd)}
                            </div>
                            <button
                              type="button"
                              disabled={submitting} onClick={() => removeItem(item.id)}
                              className="inline-flex items-center gap-1 text-xs text-danger hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>{t('Убрать', 'Remove')}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Totals Breakdown */}
                  <div className="bg-white border border-line rounded-card p-4 space-y-2">
                    <div className="flex justify-between text-muted">
                      <span>{t('Сумма без скидки', 'Subtotal')}</span>
                      <span className="font-mono tabular-nums">{formatPrice(grossTotalUsd)}</span>
                    </div>
                    {effectiveDiscountUsd > 0 && (
                      <div className="flex justify-between text-confirmed font-semibold">
                        <span>
                          {t(
                            `Скидка (−${combinedDiscountPct}%)`,
                            `Bundle / Promo Privilege (−${combinedDiscountPct}%)`
                          )}
                        </span>
                        <span className="font-mono tabular-nums">
                          -{formatPrice(effectiveDiscountUsd)}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-line flex justify-between items-baseline">
                      <span className="font-display font-bold text-sm text-ink">
                        {t('Итого к оплате', 'Total due')}
                      </span>
                      <span className="font-mono font-bold text-lg text-brand tabular-nums">
                        {formatPrice(netPayableUsd)} {currency}
                      </span>
                    </div>
                  </div>

                  {/* Phase 2 Escrow Payment Panel */}
                  {!permitted ? <p role="alert" className="text-sm text-danger">
                    {t('За эти предложения нельзя заплатить через платформу. Уберите их из корзины и проверьте способы оплаты в карточках',
                       'Platform payment unavailable. Remove these items and check payment options on the listing')}
                    {' — '}{blocked.map(i => i.title).join(', ')}
                  </p> : <>
                  {items.length > 0 && <p className="text-sm">{t('Оплату за весь маршрут принимает платформа', 'Bundle payments go to the platform')}</p>}
                  <fieldset disabled={submitting}>
                  <CheckoutSettlementPanel
                    bundleNetUsd={netPayableUsd}
                    grossAmountUsd={grossTotalUsd}
                    paymentMethod={paymentMethod}
                    onReadyChange={setReady}
                    onChangePaymentMethod={setPaymentMethod}
                    promoCode={promoCode}
                    onPromoChange={(code, pct) => {
                      setPromoCode(code);
                      setPromoPct(pct);
                    }}
                    promotions={promotions}
                    tone="light"
                  />
                  </fieldset>

                  </>}
                </>
              )}
            </div>

            {/* Footer CTA */}
            {items.length > 0 && !receiptInfo && (
              <div className="trip-actions px-4 py-3 bg-white border-t border-line flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={submitting} onClick={clearBundle}
                  className="min-h-11 text-sm text-muted hover:text-ink cursor-pointer"
                >
                  {t('Очистить', 'Clear all')}
                </button>
                <button
                  type="button"
                  disabled={submitting || storage!=="ready" || !permitted || !ready}
                  onClick={() => void handleCheckoutBundle()}
                  className="px-5 py-3 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
                >
                  {paymentMethod === 'manager_invoice' ? (
                    <CalendarCheck2 className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>
                    {!permitted || !ready ? t('Оформление недоступно', 'Checkout unavailable') : submitting
                      ? t('Оформляем…', 'Confirming Bundle...')
                      : paymentMethod === 'manager_invoice'
                        ? t(`Выставить счёт (${formatPrice(netPayableUsd)})`, `Create Unified Invoice (${formatPrice(netPayableUsd)})`)
                        : t(`Оплатить ${formatPrice(netPayableUsd)}`, `Pay bundle (${formatPrice(netPayableUsd)})`)}
                  </span>
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
