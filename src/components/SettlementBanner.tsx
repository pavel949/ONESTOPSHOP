import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, ShieldAlert, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import { onSettlement, payWithStripe, settleWithLedger, SettlementResult } from '../services/ledgerClient';

/**
 * One place that tells the guest what happens to their money after a reservation:
 * paid into escrow, waiting for card payment, waiting for a bank transfer, or under review.
 */
export default function SettlementBanner({ onOpenHub }: { onOpenHub: () => void }) {
  const { t } = useLanguage();
  const [current, setCurrent] = useState<{ sessionId: string; result: SettlementResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onSettlement((sessionId, result) => setCurrent({ sessionId, result })), []);

  // Returning from Stripe Checkout: re-check the session the webhook settles.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    const outcome = params.get('checkout');
    if (!sessionId || !outcome) return;
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);
    if (outcome === 'cancelled') {
      setCurrent({ sessionId, result: { state: 'awaiting_payment' } });
      return;
    }
    const timer = window.setTimeout(() => settleWithLedger(sessionId), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  if (!current || current.result.state === 'client_mode' || current.result.state === 'not_found') return null;
  const { state } = current.result;

  const copy: Record<string, { icon: React.ReactNode; title: string; body: string; tone: string }> = {
    escrow: {
      icon: <CheckCircle2 className="w-5 h-5 text-[#157F56]" />,
      title: t('Оплата получена и защищена эскроу', 'Payment received and held in escrow'),
      body: t('Партнёр получит деньги только после оказания услуги.', 'The partner is paid only after the service is delivered.'),
      tone: 'border-[#157F56]/25 bg-[#ECF7F2]',
    },
    awaiting_payment: {
      icon: <CreditCard className="w-5 h-5 text-[#0F4C4C]" />,
      title: t('Бронь удерживается 30 минут — завершите оплату', 'Reservation held for 30 minutes — complete payment'),
      body: t('Оплата проходит через защищённую страницу Stripe.', 'Payment is completed on a secure Stripe page.'),
      tone: 'border-[#0F4C4C]/20 bg-white',
    },
    awaiting_transfer: {
      icon: <Clock className="w-5 h-5 text-[#B7791F]" />,
      title: t('Ожидаем ваш перевод', 'Awaiting your transfer'),
      body: t('Мы подтвердим бронь, как только платёж поступит на эскроу-счёт.', 'We confirm the booking as soon as funds reach the escrow account.'),
      tone: 'border-[#B7791F]/25 bg-[#FDF6E9]',
    },
    review: {
      icon: <ShieldAlert className="w-5 h-5 text-[#C53030]" />,
      title: t('Заказ на проверке у менеджера', 'Order is under manager review'),
      body: current.result.message || t('Мы свяжемся с вами в течение часа.', 'We will contact you within an hour.'),
      tone: 'border-[#C53030]/20 bg-[#FDECEC]',
    },
  };
  const view = copy[state] || copy.review;

  return (
    <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[70] w-[min(560px,calc(100vw-32px))]">
      <div className={`rounded-2xl border shadow-[0_12px_36px_rgba(20,23,26,0.12)] p-4 flex gap-3 items-start ${view.tone}`}>
        <div className="mt-0.5 shrink-0">{view.icon}</div>
        <div className="flex-1 min-w-0 space-y-1">
          <p className="text-subhead text-[#14171A]">{view.title}</p>
          <p className="text-sm text-[#5E666E]">{view.body}</p>
          {error && <p className="text-sm text-[#C53030]">{error}</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            {state === 'awaiting_payment' && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    await payWithStripe(current.sessionId);
                  } catch (e) {
                    setError((e as Error).message);
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-[10px] bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-sm font-semibold disabled:opacity-60"
              >
                {busy ? t('Открываем…', 'Opening…') : t('Оплатить', 'Pay now')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setCurrent(null);
                onOpenHub();
              }}
              className="px-4 py-2 rounded-[10px] border border-[#14171A]/[0.12] bg-white text-sm font-semibold text-[#14171A] hover:border-[#0F4C4C]/40"
            >
              {t('Мои бронирования', 'My bookings')}
            </button>
          </div>
        </div>
        <button type="button" aria-label={t('Закрыть', 'Close')} onClick={() => setCurrent(null)} className="p-1 text-[#8A929A] hover:text-[#14171A]">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
