import { takePendingQuote, type VerifiedCheckoutResult } from './CheckoutSettlementPanel';
import { usePaymentRails } from '../services/paymentRails';
import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, CreditCard, ShieldAlert, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import { onSettlement, payWithStripe, authHeaders, SettlementResult } from '../services/ledgerClient';

/**
 * One place that tells the guest what happens to their money after a reservation:
 * paid into escrow, waiting for card payment, waiting for a bank transfer, or under review.
 */
export default function SettlementBanner({ onOpenHub }: { onOpenHub: () => void }) {
  const { t } = useLanguage();
  const rails = usePaymentRails();
  const [current, setCurrent] = useState<{ sessionId: string; result: SettlementResult | {state: 'pending'}; quote?: VerifiedCheckoutResult } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => onSettlement((sessionId, result) => {
    const quote = takePendingQuote(sessionId);
    setError(null);
    setCurrent((prior) => ({ sessionId, result, quote: quote ?? (prior?.sessionId === sessionId ? prior.quote : undefined) }));
  }), []);

  // Returning from Stripe Checkout: re-check the session the webhook settles.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get('session_id');
    const outcome = params.get('checkout');
    if (!sessionId || !outcome) return;
    const clearCheckout = () => {
      params.delete('checkout');
      params.delete('session_id');
      window.history.replaceState(window.history.state, '', window.location.pathname + (params.size ? '?' + params : '') + window.location.hash);
    };
    if (outcome === 'cancelled') {
      clearCheckout();
      setCurrent({ sessionId, result: { state: 'awaiting_payment' } });
      return;
    }
    if (outcome !== 'success' || !/^chk_[a-zA-Z0-9_]{6,60}$/.test(sessionId)) return;
    const abort = new AbortController();
    let timer: number;
    const check = async (attempt: number) => {
      let state: 'pending' | 'review' | 'escrow' = 'pending';
      try {
        const headers = await authHeaders();
        if (abort.signal.aborted) return;
        const response = await fetch('/api/ledger/checkout-status', {
          method:'POST', headers:{...headers, 'Content-Type':'application/json'},
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8000)]),
          body:JSON.stringify({sessionId}),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.state === 'escrow' || data.state === 'review') state = data.state;
        }
      } catch { /* An interrupted lookup cannot prove payment or failure. */ }
      if (abort.signal.aborted) return;
      setCurrent(previous => previous?.sessionId === sessionId ? {sessionId,result:{state}} : previous);
      if (state === 'pending' && attempt < 4) timer = window.setTimeout(() => void check(attempt + 1), 3000);
    };
    timer = window.setTimeout(() => {
      clearCheckout();
      setCurrent({sessionId,result:{state:'pending'}});
      void check(0);
    }, 0);
    return () => { abort.abort(); window.clearTimeout(timer); };
  }, []);

  if (!current || current.result.state === 'client_mode' || current.result.state === 'not_found') return null;
  const { state } = current.result;

  const { quote } = current;
  const bank = quote?.bankWireDetails;
  const wire = quote?.paymentMethod === 'bank_wire' && bank && rails.bankWire &&
    bank.bankName === rails.bankWire.bankName && bank.swiftCode === rails.bankWire.swiftCode &&
    bank.accountNumber === rails.bankWire.accountNumber && bank.accountName === rails.bankWire.accountName;
  const cash = quote?.paymentMethod === 'manager_invoice' && rails.managerInvoice;
  const copy: Record<string, { icon: React.ReactNode; title: string; body: string; tone: string }> = {
    escrow: {
      icon: <CheckCircle2 className="w-5 h-5 text-[#157F56]" />,
      title: t('Оплата получена', 'Payment received'),
      body: t('Проверьте статус брони в кабинете.', 'Check booking status in your account.'),
      tone: 'border-[#157F56]/25 bg-[#ECF7F2]',
    },
    pending: {
      icon: <Clock className="w-5 h-5" />,
      title: t('Ждём подтверждения оплаты', 'Waiting for payment confirmation'),
      body: t('Не платите повторно. Проверьте статус счёта в кабинете.', 'Do not pay again. Check your invoice in your account.'),
      tone: 'border-amber-300 bg-amber-50',
    },
    awaiting_payment: {
      icon: <CreditCard className="w-5 h-5 text-[#0F4C4C]" />,
      title: t('Ожидается оплата', 'Payment pending'),
      body: rails.card ? t('Оплата картой на странице Stripe.', 'Card payment via Stripe.') : t('Проверьте счёт в кабинете.', 'Check the invoice in your account.'),
      tone: 'border-[#0F4C4C]/20 bg-white',
    },
    awaiting_transfer: {
      icon: <Clock className="w-5 h-5 text-[#B7791F]" />,
      title: t('Счёт не оплачен. Заявка ожидает подтверждения.', 'Unpaid invoice. Request pending confirmation.'),
      body: rails.demo
        ? t('Тестовый режим. Не вносите деньги.', 'Test mode. Do not send money.')
        : cash
          ? t('Согласуйте с менеджером оплату в кассе платформы в USD. Назовите код счёта и сохраните чек.',
              'Arrange payment in USD at the platform cashier with a manager. Provide the reference and keep your receipt.')
          : wire
            ? t('Переведите сумму на счёт платформы в USD. В назначении платежа укажите весь код счёта. Дождитесь сверки.',
                'Transfer USD to the platform account. Include the full reference in the transfer memo. Allow time for verification.')
            : t('Не платите до уточнения способа оплаты в кабинете.', 'Verify payment details in your account before paying.'),
      tone: 'border-[#B7791F]/25 bg-[#FDF6E9]',
    },
    review: {
      icon: <ShieldAlert className="w-5 h-5 text-[#C53030]" />,
      title: t('Заказ на проверке у менеджера', 'Order is under manager review'),
      body: t('Проверьте статус в кабинете перед повторной заявкой или оплатой.', 'Check your account before submitting again or paying.'),
      tone: 'border-[#C53030]/20 bg-[#FDECEC]',
    },
  };
  const view = copy[state] || copy.review;

  return (
    <div role="status" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[90] max-h-[80dvh] overflow-y-auto w-[min(560px,calc(100vw-32px))]">
      <div className={`rounded-2xl border shadow-[0_12px_36px_rgba(20,23,26,0.12)] p-4 flex gap-3 items-start ${view.tone}`}>
        <div className="mt-0.5 shrink-0">{view.icon}</div>
        <div className="flex-1 min-w-0 space-y-1">
          <p className="text-subhead text-[#14171A]">{view.title}</p>
          <p className="text-sm text-[#5E666E]">{view.body}</p>
          {state === 'awaiting_transfer' && (
            <div className="break-all text-sm text-[#14171A]">
              {quote && <strong>{quote.netAmountUsd} USD</strong>}
              <p>{t('Код счёта', 'Reference')} <code className="select-all">{current.sessionId}</code></p>
              {wire && bank && !rails.demo && (
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2">
                  <dt>{t('Получатель', 'Beneficiary')}</dt><dd>{bank.accountName}</dd>
                  <dt>{t('Банк', 'Bank')}</dt><dd>{bank.bankName}</dd>
                  <dt>SWIFT</dt><dd>{bank.swiftCode}</dd>
                  <dt>{t('Счёт', 'Account')}</dt><dd className="select-all">{bank.accountNumber}</dd>
                </dl>
              )}
            </div>
          )}
          {error && <p className="text-sm text-[#C53030]">{error}</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            {state === 'awaiting_payment' && rails.card && (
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
