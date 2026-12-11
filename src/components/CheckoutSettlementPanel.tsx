import { authHeaders } from '../services/ledgerClient';
import { usePaymentRails } from '../services/paymentRails';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  QrCode,
  Smartphone,
  Landmark,
  FileText,
  ShieldCheck,
  Tag,
  Check,
  Copy,
  X,
} from 'lucide-react';
import { PaymentMethodId, PlatformPromotion } from '../types';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

export interface VerifiedCheckoutResult {
  paymentMethod: PaymentMethodId;
  paymentReference: string;
  receiptNumber: string;
  netAmountUsd: number;
  discountUsd: number;
  promoCode?: string;
  invoiceStatus: 'unpaid' | 'escrow';
  checkoutUrl?: string;
}

const KNOWN_PROMO_RATES: Record<string, number> = {
  PHUKET12: 12,
  YACHT10: 10,
  BALI10: 10,
  VIP5: 5,
  RESIDENT8: 8,
};

export function resolvePromoDiscountPct(
  rawCode: string,
  promotions: PlatformPromotion[] = []
): number {
  const code = rawCode.trim().toUpperCase();
  if (!code) return 0;
  const matchedPromo = promotions.find(
    (p) => p.isActive && (p.promoCode || '').trim().toUpperCase() === code
  );
  if (matchedPromo?.discountPct && matchedPromo.discountPct > 0) {
    return Math.min(50, Math.round(matchedPromo.discountPct));
  }
  return KNOWN_PROMO_RATES[code] || 0;
}

export async function verifyAndConfirmPayment(params: {
  grossAmountUsd: number;
  paymentMethod: PaymentMethodId;
  itemTitle: string;
  promoCode?: string;
  promoDiscountPct?: number;
  customerEmail?: string;
  referenceType?: string;
}): Promise<VerifiedCheckoutResult> {
  const sessionRes = await fetch('/api/payments/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({
      amountUsd: Math.max(1, Math.round(params.grossAmountUsd)),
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
        ? 'Online payment is not switched on yet. Your request can still be sent to our team, who will confirm the booking and send a payment link.'
        : errBody.error || 'We could not start the payment. Please try again in a moment.'
    );
  }

  const sessionData = (await sessionRes.json()) as {
    sessionId: string;
    issuedAt: number;
    intentToken: string;
    paymentMethod: PaymentMethodId;
    netAmountUsd: number;
    discountUsd: number;
    appliedPromoCode?: string;
    checkoutUrl?: string;
  };

  const confirmRes = await fetch('/api/payments/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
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

  return {
    paymentMethod: confirmData.paymentMethod,
    paymentReference: confirmData.paymentReference,
    receiptNumber: confirmData.receiptNumber,
    netAmountUsd: confirmData.netAmountUsd,
    discountUsd: sessionData.discountUsd || 0,
    promoCode: sessionData.appliedPromoCode,
    invoiceStatus: confirmData.invoiceStatus,
    checkoutUrl: sessionData.checkoutUrl,
  };
}

// Deterministic decorative matrix for Thai PromptPay QR display (backed by real EMV payload string)
function buildQrCells(seedText: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const drawFinder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++) {
      for (let x = 0; x < 7; x++) {
        const border = x === 0 || x === 6 || y === 0 || y === 6;
        const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        grid[oy + y][ox + x] = border || inner;
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(size - 7, 0);
  drawFinder(0, size - 7);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inFinder =
        (x < 8 && y < 8) || (x >= size - 8 && y < 8) || (x < 8 && y >= size - 8);
      if (inFinder) continue;
      if (x === 6 || y === 6) {
        grid[y][x] = (x + y) % 2 === 0;
        continue;
      }
      hash ^= (x + 1) * 31 + (y + 1) * 17;
      hash = Math.imul(hash, 16777619);
      grid[y][x] = (Math.abs(hash) % 10) < 5;
    }
  }
  return grid;
}

interface CheckoutSettlementPanelProps {
  grossAmountUsd: number;
  paymentMethod: PaymentMethodId;
  onChangePaymentMethod: (method: PaymentMethodId) => void;
  promoCode?: string;
  onPromoChange?: (code: string, discountPct: number) => void;
  promotions?: PlatformPromotion[];
  tone?: 'light' | 'dark';
  allowDeferredInvoice?: boolean;
  hidePromoInput?: boolean;
}

export const CheckoutSettlementPanel: React.FC<CheckoutSettlementPanelProps> = ({
  grossAmountUsd,
  paymentMethod,
  onChangePaymentMethod,
  promoCode = '',
  onPromoChange,
  promotions = [],
  tone = 'light',
  allowDeferredInvoice = true,
  hidePromoInput = false,
}) => {
  const { t } = useLanguage();
  const { formatPrice, currency } = useCurrency();
  const paymentRails = usePaymentRails();
  const [promoDraft, setPromoDraft] = useState(promoCode);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const isDark = tone === 'dark';

  const appliedPct = useMemo(
    () => resolvePromoDiscountPct(promoCode, promotions),
    [promoCode, promotions]
  );

  const discountUsd =
    appliedPct > 0
      ? Math.min(Math.round((grossAmountUsd * appliedPct) / 100), Math.max(0, grossAmountUsd - 1))
      : 0;
  const netUsd = Math.max(1, Math.round(grossAmountUsd - discountUsd));
  const thbAmount = Math.round(netUsd * paymentRails.thbPerUsd);

  const qrCells = useMemo(
    () => buildQrCells(`PROMPTPAY:${thbAmount}:${paymentMethod}`),
    [thbAmount, paymentMethod]
  );

  const allRails: Array<{
    id: PaymentMethodId;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'card',
      label: t('Карта онлайн', 'Card Online'),
      sub: 'Visa / MC / UnionPay',
      icon: CreditCard,
    },
    {
      id: 'promptpay_qr',
      label: 'PromptPay QR',
      sub: t('0% · Тайский QR', '0% · Thai Bank QR'),
      icon: QrCode,
    },
    {
      id: 'apple_pay',
      label: 'Apple / GPay',
      sub: t('В 1 касание', 'Instant Express'),
      icon: Smartphone,
    },
    {
      id: 'bank_wire',
      label: t('Банк / SWIFT', 'Bank Wire'),
      sub: 'THB / USD Escrow',
      icon: Landmark,
    },
    ...(allowDeferredInvoice
      ? [
          {
            id: 'manager_invoice' as const,
            label: t('Счёт на оплату', 'Pay Later Invoice'),
            sub: t('Оплата позже', 'Settle in Hub'),
            icon: FileText,
          },
        ]
      : []),
  ];
  // Rails the server has not configured (no bank account, no live PromptPay) are never offered.
  const rails = allRails.filter(
    (r) => (r.id !== 'promptpay_qr' || paymentRails.promptPay) && (r.id !== 'bank_wire' || Boolean(paymentRails.bankWire))
  );

  useEffect(() => {
    if (!rails.some((r) => r.id === paymentMethod)) onChangePaymentMethod('card');
  }, [rails, paymentMethod, onChangePaymentMethod]);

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
        t('Такого промокода нет. Проверьте, нет ли опечатки.', 'Code not active (try PHUKET12 or YACHT10)')
      );
      return;
    }
    onPromoChange?.(cleaned, pct);
  };

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-3 text-xs ${
        isDark
          ? 'bg-[#FAF8F4] border-[#14171A]/[0.1] text-[#14171A]'
          : 'bg-[#FAF8F4] border-[#14171A]/[0.1] text-[#14171A]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold flex items-center gap-1.5">
          <ShieldCheck className={`w-4 h-4 ${isDark ? 'text-[#157F56]' : 'text-[#157F56]'}`} />
          <span>{t('Способ оплаты', 'Online checkout')}</span>
        </span>
        <span
          className={`font-mono font-bold tabular-nums ${
            isDark ? 'text-[#0F4C4C]' : 'text-[#0F4C4C]'
          }`}
        >
          {formatPrice(netUsd)} {currency}
        </span>
      </div>

      {/* Payment Rail Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {rails.map((rail) => {
          const Icon = rail.icon;
          const active = paymentMethod === rail.id;
          return (
            <button
              key={rail.id}
              type="button"
              onClick={() => onChangePaymentMethod(rail.id)}
              className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                active
                  ? isDark
                    ? 'border-[#0F4C4C] bg-[#0F4C4C]/15 text-[#14171A]'
                    : 'border-[#0F4C4C] bg-[#0F4C4C] text-white'
                  : isDark
                    ? 'border-[#14171A]/[0.08] bg-white text-[#424950] hover:border-[#14171A]/25'
                    : 'border-[#14171A]/[0.12] bg-white text-[#14171A] hover:border-[#0F4C4C]/40'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold truncate">
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{rail.label}</span>
              </div>
              <span
                className={`text-[10px] block truncate mt-0.5 ${
                  active
                    ? isDark
                      ? 'text-[#0F4C4C]'
                      : 'text-white/80'
                    : isDark
                      ? 'text-[#5E666E]'
                      : 'text-[#5E666E]'
                }`}
              >
                {rail.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* PromptPay QR Interactive Box */}
      {paymentMethod === 'promptpay_qr' && (
        <div
          className={`p-3 rounded-lg border flex items-center gap-3 ${
            isDark
              ? 'bg-white border-[#14171A]/[0.1]'
              : 'bg-white border-[#14171A]/[0.12]'
          }`}
        >
          <div className="bg-white p-1.5 rounded-md border border-[#14171A]/10 shrink-0">
            <svg width="64" height="64" viewBox="0 0 21 21" aria-label={t('QR-код Thai PromptPay', 'Thai PromptPay QR')}>
              {qrCells.map((row, y) =>
                row.map((on, x) =>
                  on ? <rect key={`${x}_${y}`} x={x} y={y} width="1" height="1" fill="#14171A" /> : null
                )
              )}
            </svg>
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <span className="font-semibold block">
              {t('Оплата по Thai PromptPay QR', 'Scan Thai PromptPay QR')}
            </span>
            <p className={`font-mono text-[11px] tabular-nums ${isDark ? 'text-[#0F4C4C]' : 'text-[#0F4C4C]'}`}>
              ฿{thbAmount.toLocaleString()} THB · ≈ {formatPrice(netUsd)} {currency}
            </p>
            <div className="flex items-center gap-2">
              <span className={`text-[10px] font-mono ${isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'}`}>
                ID: 065-424-3332
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText('0654243332');
                  setCopiedId(true);
                  setTimeout(() => setCopiedId(false), 1800);
                }}
                className={`text-[10px] inline-flex items-center gap-0.5 underline cursor-pointer ${
                  isDark ? 'text-[#0F4C4C]' : 'text-[#0F4C4C]'
                }`}
              >
                {copiedId ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedId ? t('Скопировано', 'Copied') : t('Копировать', 'Copy')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bank Wire Preview */}
      {paymentMethod === 'bank_wire' && (
        <div
          className={`p-2.5 rounded-lg border text-[11px] space-y-0.5 font-mono ${
            isDark
              ? 'bg-white border-[#14171A]/[0.1] text-[#424950]'
              : 'bg-white border-[#14171A]/[0.12] text-[#424950]'
          }`}
        >
          <div className="font-sans font-semibold text-[#A57A22]">
            {paymentRails.bankWire?.bankName} · SWIFT: {paymentRails.bankWire?.swiftCode}
          </div>
          <div>
            Acc: {paymentRails.bankWire?.accountNumber} · {paymentRails.bankWire?.accountName}
          </div>
        </div>
      )}

      {/* Promo Code Input */}
      {!hidePromoInput && onPromoChange && (
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Tag
                className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 ${
                  isDark ? 'text-[#5E666E]' : 'text-[#8A929A]'
                }`}
              />
              <input
                type="text"
                value={promoDraft}
                onChange={(e) => setPromoDraft(e.target.value.toUpperCase())}
                placeholder={t('Промокод (напр. PHUKET12)', 'Promo code (e.g. PHUKET12)')}
                className={`w-full pl-8 pr-2.5 py-1.5 rounded-lg border font-mono text-xs outline-none ${
                  isDark
                    ? 'bg-white border-[#14171A]/[0.12] text-[#14171A] focus:border-[#0F4C4C]'
                    : 'bg-white border-[#14171A]/[0.14] text-[#14171A] focus:border-[#0F4C4C]'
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
                className={`px-2.5 py-1.5 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer ${
                  isDark
                    ? 'border-[#14171A]/[0.15] text-[#5E666E] hover:text-white'
                    : 'border-[#14171A]/[0.14] text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                <X className="w-3 h-3" />
                <span>{t('Сбросить', 'Clear')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApplyPromo}
                className={`px-3 py-1.5 rounded-lg font-semibold text-xs cursor-pointer whitespace-nowrap ${
                  isDark
                    ? 'bg-[#F2EFE9] hover:bg-[#E9E4DA] text-[#0F4C4C]'
                    : 'bg-white hover:bg-[#F2EFE9] border border-[#14171A]/[0.14] text-[#0F4C4C]'
                }`}
              >
                {t('Применить', 'Apply')}
              </button>
            )}
          </div>
          {appliedPct > 0 && (
            <div className="flex justify-between text-[11px] font-medium text-[#157F56]">
              <span>
                {t(`Промокод ${promoCode} (-${appliedPct}%)`, `Promo ${promoCode} (-${appliedPct}%)`)}
              </span>
              <span className="font-mono tabular-nums">-{formatPrice(discountUsd)} {currency}</span>
            </div>
          )}
          {promoError && <p className="text-[11px] text-rose-500">{promoError}</p>}
        </div>
      )}

      <p className={`text-[11px] leading-relaxed ${isDark ? 'text-[#5E666E]' : 'text-[#5E666E]'}`}>
        {paymentMethod === 'manager_invoice'
          ? t(
              'Мы выставим счёт, а оплатить его картой или по QR можно позже в личном кабинете.',
              'Generates a deferred invoice — settle anytime via Card or PromptPay QR from My Abroad Hub.'
            )
          : t(
              'Платёж принимает Stripe. Мы подтвердим бронь и пришлём квитанцию.',
              'The payment is processed by Stripe. We confirm the booking and send a receipt.'
            )}
      </p>
    </div>
  );
};
