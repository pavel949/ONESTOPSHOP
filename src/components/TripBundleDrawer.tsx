import {writeBatch} from 'firebase/firestore';
import {db,auth} from '../firebase';
import {savedBundleItems} from '../services/bundleRecovery85';
import {stageBundle} from '../domain/bundle83';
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
  verticals, onCommitted,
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
    items,
    drawerOpen,
    setDrawerOpen,
    removeItem,
    clearBundle,
    grossTotalUsd,
    distinctPillarsCount,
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
      case 'service': return !servicePaymentOptions(providerPolicy(payload.provider)).platform;
      case 'charter': return !servicePaymentOptions(forCharters(payload.charter)).platform;
      case 'stay': return !servicePaymentOptions(forStays(payload.stay)).platform;
      case 'complex_unit': return !servicePaymentOptions(forProperties(payload.complex),payload.complex.managedByTeam).platform;
      case 'offering': {
        const group = verticals.find(v => v.id === payload.offering.verticalId && v.isActive)?.group;
        if (!group) return true;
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
    if (!ready || !permitted || submitting || items.length === 0) return;
    if (!uid || !isAuthenticated) {
      onRequireAuth();
      return;
    }

    busy.current=true;
    setSubmitting(true);
    try {
      // A lost commit response or a second tab must not start another payment session.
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

      if (!allowedRef.current) {
        setErrorMsg(t('Условия оплаты изменились. Перед повторным оформлением проверьте заказы в профиле.', 'Payment terms changed. Check your orders in your profile.'));
        return;
      }
      const batch = writeBatch(db);
      await stageBundle(batch,uid,items,payment.discountUsd,async (index,bundleLine,itemDiscount)=>{
        const item=items[index];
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
            charter: p.charter,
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
    } catch {
      setErrorMsg(t('Не удалось подтвердить маршрут. Корзина сохранена. Сначала проверьте счета в личном кабинете. Если заказ уже есть, не оформляйте его заново.', 'Unable to confirm trip. Your basket is saved. Check invoices before retrying. Do not rebook an existing order.'));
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
    if (pillar === 'stays') return t('Жильё', 'Residence');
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
            aria-label={t('Ваш маршрут', 'Concierge Trip Bundle')}
            className="w-full max-w-lg bg-[#FAF8F4] text-[#14171A] h-full shadow-2xl border-l border-[#14171A]/[0.1] flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-white border-b border-[#14171A]/[0.08] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0F4C4C] text-white flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-panel text-[#14171A]">
                    {t('Маршрут поездки', 'One-Stop Trip Bundle')}
                  </h2>
                  <p className="text-[11px] text-[#5E666E]">
                    {t(
                      'Жильё, трансфер и впечатления можно оплатить вместе',
                      'Combine stays, yacht charters & arrival care in one checkout'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('Закрыть корзину', 'Close Trip Bundle')}
                className="p-1.5 rounded-lg text-[#5E666E] hover:text-[#14171A] hover:bg-[#FAF8F4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {errorMsg && (
                    <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                      {errorMsg}
                      <button type="button" className="underline block min-h-11" onClick={()=>{setDrawerOpen(false);onGoToMyHub()}}>{t('Проверить заказы','Check orders')}</button>
                    </div>
                  )}
              {receiptInfo ? (
                <div className="bg-white border border-[#157F56]/30 rounded-2xl p-6 text-center space-y-4">
                  <CheckCircle2 className="w-10 h-10 text-[#157F56] mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-card text-[#14171A]">
                      {receiptInfo.invoiceStatus === 'review'
                        ? t('Заказы сохранены. Проверяем счёт. Не оплачивайте повторно.', 'Orders saved. Invoice under review. Do not pay again.')
                        : receiptInfo.invoiceStatus === 'unpaid'
                        ? t('Счёт готов', 'Unified Bundle Invoice Ready')
                        : t('Оплата получена', 'Payment received')}
                    </h3>
                    <p className="text-[#5E666E]">
                      {t(
                        `Позиций в заказе — ${receiptInfo.itemCount} · Квитанция ${receiptInfo.receiptNumber}`,
                        `${receiptInfo.itemCount} reservations synced · Receipt ${receiptInfo.receiptNumber}`
                      )}
                    </p>
                    <div className="font-mono font-bold text-base text-[#0F4C4C] pt-1 tabular-nums">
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
                      className="px-4 py-2.5 rounded-xl bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold cursor-pointer"
                    >
                      {t('Открыть личный кабинет', 'Open My Abroad Hub')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReceiptInfo(null);
                        setDrawerOpen(false);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-white border border-[#14171A]/[0.14] text-[#14171A] font-medium cursor-pointer"
                    >
                      {t('Продолжить выбор', 'Keep Exploring')}
                    </button>
                  </div>
                </div>
              ) : items.length === 0 ? (
                <div className="bg-white border border-dashed border-[#14171A]/[0.16] rounded-2xl p-8 text-center space-y-3">
                  <Sparkles className="w-8 h-8 text-[#C89B3C] mx-auto" />
                  <h3 className="text-card text-[#14171A]">
                    {t('Маршрут пока пуст', 'Your concierge bag is empty')}
                  </h3>
                  <p className="text-[#5E666E] leading-relaxed">
                    {t(
                      'Добавьте в маршрут жильё, трансфер или морскую прогулку. Если выберете предложения из двух или более разделов, скидка 5% на весь маршрут применится автоматически.',
                      'Add a villa, airport chauffeur, or private yacht from any marketplace. Combining 2+ categories unlocks an automatic 5% Multi-Vertical Privilege.'
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {/* Multi-Vertical Privilege Banner */}
                  <div
                    className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 ${
                      bundleDiscountPct > 0
                        ? 'bg-[#FDF6E9] border-[#C89B3C]/45 text-[#14171A]'
                        : 'bg-white border-[#14171A]/[0.1] text-[#5E666E]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Sparkles
                        className={`w-4 h-4 shrink-0 ${
                          bundleDiscountPct > 0 ? 'text-[#A57A22]' : 'text-[#8A929A]'
                        }`}
                      />
                      <span className="leading-snug">
                        {bundleDiscountPct > 0
                          ? t(
                              `Вы выбрали услуги из нескольких разделов. Скидка 5% на весь заказ уже учтена.`,
                              `Multi-Vertical Bundle (${distinctPillarsCount} pillars): Automatic 5% Privilege unlocked!`
                            )
                          : t(
                              'Чтобы получить скидку 5% на весь маршрут, добавьте услугу из другого раздела. Например, аренду автомобиля или яхты.',
                              'Add 1 item from another category (e.g. Stay + Transfer or Yacht) to unlock 5% off everything.'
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
                          className="bg-white border border-[#14171A]/[0.08] rounded-xl p-3.5 flex items-start justify-between gap-3 shadow-xs"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[#FAF8F4] border border-[#14171A]/[0.08] flex items-center justify-center shrink-0 text-[#0F4C4C]">
                              <PIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A57A22]">
                                {getPillarLabel(item.pillar)}
                              </div>
                              <div className="font-display font-bold text-sm text-[#14171A] truncate">
                                {item.title}
                              </div>
                              {item.subtitle && (
                                <div className="text-[11px] text-[#5E666E] truncate">
                                  {item.subtitle}
                                </div>
                              )}
                              <div className="text-[11px] font-mono text-[#7C848D]">
                                {item.dateLabel}
                                {item.area ? ` · ${item.area}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0 space-y-1.5">
                            <div className="font-mono font-bold text-sm text-[#14171A] tabular-nums">
                              {formatPrice(item.grossUsd)}
                            </div>
                            <button
                              type="button"
                              disabled={submitting} onClick={() => removeItem(item.id)}
                              className="inline-flex items-center gap-1 text-[11px] text-rose-600 hover:underline cursor-pointer"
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
                  <div className="bg-white border border-[#14171A]/[0.08] rounded-xl p-4 space-y-2">
                    <div className="flex justify-between text-[#5E666E]">
                      <span>{t('Сумма без скидки', 'Subtotal')}</span>
                      <span className="font-mono tabular-nums">{formatPrice(grossTotalUsd)}</span>
                    </div>
                    {effectiveDiscountUsd > 0 && (
                      <div className="flex justify-between text-[#157F56] font-semibold">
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
                    <div className="pt-2 border-t border-[#14171A]/[0.08] flex justify-between items-baseline">
                      <span className="font-display font-bold text-sm text-[#14171A]">
                        {t('Итого к оплате', 'Total due')}
                      </span>
                      <span className="font-mono font-bold text-lg text-[#0F4C4C] tabular-nums">
                        {formatPrice(netPayableUsd)} {currency}
                      </span>
                    </div>
                  </div>

                  {/* Phase 2 Escrow Payment Panel */}
                  {!permitted ? <p role="alert" className="text-sm text-rose-800">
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
              <div className="px-6 py-4 bg-white border-t border-[#14171A]/[0.08] flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={submitting} onClick={clearBundle}
                  className="text-xs text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                >
                  {t('Очистить', 'Clear all')}
                </button>
                <button
                  type="button"
                  disabled={submitting || !permitted || !ready}
                  onClick={() => void handleCheckoutBundle()}
                  className="px-5 py-3 rounded-xl bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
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
