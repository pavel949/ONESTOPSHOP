import { checkoutBaht, checkoutTotals, promoForDisplay as resolvePromoDiscountPct } from '../domain/checkoutPricing';
import { formatThb, getThbPerUsd, isValidThbPerUsd } from '../domain/seasonRules';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { authHeaders } from '../services/ledgerClient';
import { isDemoBankAccount, usePaymentRails, type BankWireDetails } from '../services/paymentRails';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Landmark,
  FileText,
  ShieldCheck,
  Tag,
  X,
} from 'lucide-react';
import { PaymentMethodId, PlatformPromotion } from '../types';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

import { storePendingQuote, takePendingQuote, type VerifiedCheckoutResult } from '../domain/pendingQuotes';
export type { VerifiedCheckoutResult };
export { takePendingQuote };
export { promoForDisplay as resolvePromoDiscountPct } from '../domain/checkoutPricing';

export async function verifyAndConfirmPayment(params: {
  grossAmountUsd: number;
  paymentMethod: PaymentMethodId;
  itemTitle: string;
  promoCode?: string;
  promoDiscountPct?: number;
  customerEmail?: string;
  referenceType?: string;
}): Promise<VerifiedCheckoutResult> {
  if (!Number.isFinite(params.grossAmountUsd) || params.grossAmountUsd < 1) {
    throw new Error('Price unavailable');
  }
  const gross = params.referenceType==='booking_short_stay'
    ? Math.round(params.grossAmountUsd*100)/100
    : Math.round(params.grossAmountUsd);
  const expected = checkoutTotals(gross, params.promoDiscountPct || 0);
  const sessionRes = await fetch('/api/payments/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({
      amountUsd: gross,
      paymentMethod: params.paymentMethod,
      itemTitle: params.itemTitle,
      promoCode: params.promoCode || undefined,
      promoDiscountPct: params.promoDiscountPct || undefined,
      customerEmail: params.customerEmail || undefined,
      referenceType: params.referenceType || 'booking',
    }),
  });

  if (!sessionRes.ok) {
    const errBody = (await sessionRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(
      sessionRes.status === 503
        ? 'This payment method is unavailable. No payment was taken.'
        : errBody.error || 'We could not start the payment. Please try again in a moment.'
    );
  }

  const sessionData = (await sessionRes.json()) as {
    sessionId: string;
    settlement: string;
    settlementCurrency: string;
    thbAmount: number;
    thbPerUsd: number;
    grossAmountUsd: number;
    bankWireDetails?: BankWireDetails & { referenceCode: string };
    issuedAt: number;
    intentToken: string;
    paymentMethod: PaymentMethodId;
    netAmountUsd: number;
    discountUsd: number;
    appliedPromoCode?: string;
    checkoutUrl?: string;
  };

  if (sessionData.settlement !== 'server' || !sessionData.sessionId?.startsWith('chk_') ||
      sessionData.paymentMethod !== params.paymentMethod || !sessionData.intentToken ||
      sessionData.settlementCurrency !== 'USD' || sessionData.grossAmountUsd !== gross ||
      sessionData.netAmountUsd !== expected.netAmountUsd || sessionData.discountUsd !== expected.discountUsd ||
      !isValidThbPerUsd(sessionData.thbPerUsd) ||
      sessionData.thbAmount !== checkoutBaht(expected.netAmountUsd, sessionData.thbPerUsd) ||
      (params.paymentMethod === 'bank_wire' && sessionData.bankWireDetails?.referenceCode !== sessionData.sessionId)) {
    throw new Error('Cannot verify the price or payment method. Please review the order.');
  }
  const confirmRes = await fetch('/api/payments/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({
      referenceType: params.referenceType || "booking",
      sessionId: sessionData.sessionId,
      netAmountUsd: sessionData.netAmountUsd,
      paymentMethod: sessionData.paymentMethod,
      issuedAt: sessionData.issuedAt,
      intentToken: sessionData.intentToken,
    }),
  });

  if (!confirmRes.ok) {
    const errBody = (await confirmRes.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Payment verification failed');
  }

  const confirmData = (await confirmRes.json()) as {
    verified: boolean;
    paymentMethod: PaymentMethodId;
    paymentReference: string;
    receiptNumber: string;
    netAmountUsd: number;
    invoiceStatus: 'unpaid' | 'escrow';
  };

  if (!confirmData.verified || confirmData.paymentReference !== sessionData.sessionId ||
      confirmData.invoiceStatus !== 'unpaid' || confirmData.paymentMethod !== params.paymentMethod ||
      confirmData.netAmountUsd !== sessionData.netAmountUsd || !confirmData.receiptNumber) {
    throw new Error('Unable to verify invoice');
  }
  const quote: VerifiedCheckoutResult = {
    bankWireDetails: sessionData.bankWireDetails,
    paymentMethod: confirmData.paymentMethod,
    paymentReference: confirmData.paymentReference,
    receiptNumber: confirmData.receiptNumber,
    netAmountUsd: confirmData.netAmountUsd,
    thbAmount: sessionData.thbAmount,
    discountUsd: sessionData.discountUsd || 0,
    promoCode: sessionData.appliedPromoCode,
    invoiceStatus: confirmData.invoiceStatus,
    checkoutUrl: sessionData.checkoutUrl,
  };
  storePendingQuote(quote);
  return quote;
}

interface CheckoutSettlementPanelProps {
  bundleNetUsd?: number;
  grossAmountUsd: number;
  paymentMethod: PaymentMethodId;
  onChangePaymentMethod: (method: PaymentMethodId) => void;
  promoCode?: string;
  onPromoChange?: (code: string, discountPct: number) => void;
  promotions?: PlatformPromotion[];
  tone?: 'light' | 'dark';
  allowDeferredInvoice?: boolean;
  hidePromoInput?: boolean;
  onReadyChange?: (ready: boolean) => void;
}

export const CheckoutSettlementPanel: React.FC<CheckoutSettlementPanelProps> = ({
  grossAmountUsd,
  paymentMethod,
  onChangePaymentMethod,
  promoCode = '',
  onPromoChange,
  promotions = [],
  tone = 'light',
  bundleNetUsd,
  allowDeferredInvoice = true,
  hidePromoInput = false,
  onReadyChange,
}) => {
  const { t } = useLanguage();
  const { formatPrice, currency } = useCurrency();
  const paymentRails = usePaymentRails();
  const [promoDraft, setPromoDraft] = useState(promoCode);
  const [promoError, setPromoError] = useState<string | null>(null);
  const isDark = tone === 'dark';

  const appliedPct = useMemo(
    () => resolvePromoDiscountPct(promoCode, promotions),
    [promoCode, promotions]
  );

  const gross = Math.round(grossAmountUsd*100)/100;
  const { discountUsd, netAmountUsd } = checkoutTotals(gross, appliedPct);
  const netUsd = bundleNetUsd ?? netAmountUsd;
  const liveThbRate = isValidThbPerUsd(paymentRails.thbPerUsd) ? paymentRails.thbPerUsd : getThbPerUsd();
  const knownThbRate = isValidThbPerUsd(liveThbRate);
  const estimate = (usd: number) => currency === 'THB'
    ? formatThb(Math.round(checkoutBaht(usd, liveThbRate)))
    : formatPrice(usd, undefined, { exact: true });
  const sandboxBank = isDemoBankAccount(paymentRails.bankWire);
  const bankRail = {
    id: 'bank_wire' as const,
    label: t('Банковским переводом', 'Bank transfer'),
    sub: sandboxBank
      ? t('Тестовый счёт (песочница)', 'Sandbox test account')
      : t('По реквизитам из счёта', 'To the account on the invoice'),
    icon: Landmark,
  };
  const managerRail = {
    id: 'manager_invoice' as const,
    label: t('Через специалиста', 'Via manager'),
    sub: t('Подтвердим и пришлём счёт', 'We confirm and send an invoice'),
    icon: FileText,
  };
  const allRails: Array<{
    id: PaymentMethodId;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'card',
      label: t('Картой онлайн', 'Card Online'),
      sub: 'Stripe · USD',
      icon: CreditCard,
    },
    ...(sandboxBank && allowDeferredInvoice
      ? [managerRail, bankRail]
      : [bankRail, ...(allowDeferredInvoice ? [managerRail] : [])]),
  ];
  // Rails the server has not configured (no bank account, no live PromptPay) are never offered.
  const rails = allRails.filter((r) =>
    r.id === 'bank_wire' ? !!paymentRails.bankWire :
    r.id === 'manager_invoice' ? paymentRails.managerInvoice === true : paymentRails.card === true
  );
  const selected = rails.some((r) => r.id === paymentMethod);
  const first = rails[0]?.id;
  const validPrice = Number.isFinite(grossAmountUsd) && grossAmountUsd >= 1;
  useEffect(() => {
    if (!selected && first) onChangePaymentMethod(first);
    onReadyChange?.(selected && validPrice);
  }, [first, selected, validPrice, onChangePaymentMethod, onReadyChange]);

  const handleApplyPromo = () => {
    setPromoError(null);
    const cleaned = promoDraft.trim().toUpperCase();
    if (!cleaned) {
      onPromoChange?.('', 0);
      return;
    }
    const pct = resolvePromoDiscountPct(cleaned, promotions);
    if (pct <= 0) {
      setPromoError(
        t('Промокод не найден. Проверьте, правильно ли вы его ввели.', 'Invalid promo code')
      );
      return;
    }
    onPromoChange?.(cleaned, pct);
  };

  return (
    <div
      className={`rounded-card border p-3.5 space-y-3 text-xs ${
        isDark
          ? 'bg-mist border-ink/[0.1] text-ink'
          : 'bg-mist border-ink/[0.1] text-ink'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold flex items-center gap-1.5">
          <ShieldCheck className={`w-4 h-4 ${isDark ? 'text-confirmed' : 'text-confirmed'}`} />
          <span>{t('Способ оплаты', 'Payment method')}</span>
        </span>
        <span
          className={`font-mono font-bold tabular-nums ${
            isDark ? 'text-brand' : 'text-brand'
          }`}
        >
          {validPrice ? `${netUsd} USD` : t('Не удалось узнать цену', 'Price unavailable')}
          {validPrice && currency !== 'USD' && (currency !== 'THB' || knownThbRate) &&
            <small className="block">≈ {estimate(netUsd)} {currency}</small>}
        </span>
      </div>

      {/* Payment Rail Selector */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-1.5">
        {rails.map((rail) => {
          const Icon = rail.icon;
          const active = paymentMethod === rail.id;
          return (
            <button
              key={rail.id}
              aria-pressed={active}
              type="button"
              onClick={() => onChangePaymentMethod(rail.id)}
              className={`p-2 rounded-ctl border text-left transition-all cursor-pointer ${
                active
                  ? isDark
                    ? 'border-brand bg-brand/15 text-ink'
                    : 'border-brand bg-brand text-white'
                  : isDark
                    ? 'border-line bg-white text-body hover:border-ink/25'
                    : 'border-line bg-white text-ink hover:border-brand/40'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="break-words">{rail.label}</span>
              </div>
              <span
                className={`text-xs block mt-0.5 ${
                  active
                    ? isDark
                      ? 'text-brand'
                      : 'text-white/80'
                    : isDark
                      ? 'text-muted'
                      : 'text-muted'
                }`}
              >
                {rail.sub}
              </span>
            </button>
          );
        })}
      </div>

      {paymentRails.demo && (
        <p role="alert" className="rounded-ctl border border-ochre/30 bg-ochre-50 px-3 py-2 text-xs text-ochre leading-relaxed">
          {allowDeferredInvoice && paymentRails.managerInvoice
            ? t(
                'Тестовый режим оплаты: списания отключены. Для реального заказа выберите «Через специалиста» — команда проверит даты и выставит актуальный счёт.',
                'Payment sandbox active: live charges are off. For a real order, choose "Via manager" — our team will verify dates and send a confirmed invoice.',
              )
            : t(
                'Тестовый режим оплаты. Не переводите деньги по тестовым реквизитам.',
                'Test payment mode. Do not send money to sandbox account details.',
              )}
        </p>
      )}
      {!first && (
        <div className="rounded-card bg-brand-50 p-3 text-sm text-ink">
          <p role="status">{t(
            'Сейчас оплатить здесь нельзя. Напишите нам, чтобы уточнить наличие и условия. Сообщение не подтверждает бронь.',
            'Payment is unavailable here. Contact us to check availability and terms. A message does not confirm a booking.'
          )}</p>
          <a className="inline-flex min-h-11 items-center font-semibold underline" target="_blank" rel="noopener noreferrer"
            href={buildAdminWhatsAppUrl(t('Здравствуйте. Помогите, пожалуйста, оформить заказ.', 'Hello, could you help me place an order?'))}>
            {t('Написать специалисту в WhatsApp', 'Contact a manager on WhatsApp')}
          </a>
        </div>
      )}

      {/* Promo Code Input */}
      {!hidePromoInput && onPromoChange && (
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Tag
                className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-muted' : 'text-subtle'
                }`}
              />
              <input
                type="text"
                value={promoDraft}
                onChange={(e) => setPromoDraft(e.target.value.toUpperCase())}
                placeholder={t('Промокод', 'Promo code')}
                className={`w-full pl-8 pr-2.5 py-1.5 rounded-ctl border font-mono text-xs outline-none ${
                  isDark
                    ? 'bg-white border-line text-ink focus:border-brand'
                    : 'bg-white border-ink/[0.14] text-ink focus:border-brand'
                }`}
              />
            </div>
            {appliedPct > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setPromoDraft('');
                  setPromoError(null);
                  onPromoChange('', 0);
                }}
                className={`px-2.5 py-1.5 rounded-ctl border text-xs inline-flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'border-ink/[0.15] text-muted hover:text-white'
                    : 'border-ink/[0.14] text-muted hover:text-ink'
                }`}
              >
                <X className="w-3 h-3" />
                <span>{t('Сбросить', 'Clear')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApplyPromo}
                className={`px-3 py-1.5 rounded-ctl font-semibold text-xs cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'bg-wash hover:bg-sand text-brand'
                    : 'bg-white hover:bg-wash border border-ink/[0.14] text-brand'
                }`}
              >
                {t('Применить', 'Apply')}
              </button>
            )}
          </div>
          {bundleNetUsd == null && appliedPct > 0 && (
            <div className="flex justify-between text-xs font-medium text-confirmed">
              <span>
                {t(`Промокод ${promoCode} (-${appliedPct}%)`, `Promo ${promoCode} (-${appliedPct}%)`)}
              </span>
              <span className="font-mono tabular-nums">-{discountUsd} USD</span>
            </div>
          )}
          {promoError && <p className="text-xs text-danger">{promoError}</p>}
        </div>
      )}

      <p className={`text-xs leading-relaxed ${isDark ? 'text-muted' : 'text-muted'}`}>
        {selected && (paymentMethod === 'manager_invoice'
          ? t('Мы получим заявку, проверим даты и договоримся с вами об оплате. Сейчас платить не нужно.',
              'We receive your request, check the dates and agree on payment with you. Nothing to pay now.')
          : paymentMethod === 'bank_wire'
            ? t('Сразу после заявки покажем реквизиты, сумму и код платежа. Они останутся в вашем кабинете. Бронь подтвердим, когда придёт перевод.',
                'Right after the request you get the account, amount and payment code. They stay in your account. We confirm the booking once the transfer arrives.')
            : t('Оплатить картой можно после проверки заявки. Дождитесь подтверждения брони.',
                'Card payment follows order validation. Booking requires confirmation.'))}
      </p>
    </div>
  );
};
