import { useState } from 'react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';
import { saleHundredths } from '../domain/saleFinanceInput';
import { paymentReference } from '../domain/paymentReference';

type Estimate = {
  paid: number;
  remaining: number;
  digest: string;
  physicalId: string;
  access: 'revoke' | 'transfer' | 'keep';
};
export function SaleCancellation86({
  dealId,
  reload,
}: {
  dealId: string;
  reload: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [review, setReview] = useState<Estimate | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const valid =
    review &&
    confirmed &&
    reason.trim().length >= 5 &&
    paymentReference(reference) &&
    (!review.paid || review.paid === saleHundredths(amount));
  async function run() {
    if (busy || (review && !valid)) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/admin/sale-finance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(await authHeaders()),
        },
        body: JSON.stringify(
          review
            ? {
                action: 'cancelSale',
                dealId,
                amountCents: saleHundredths(amount),
                digest: review.digest,
                reference,
                reason,
                confirmed,
              }
            : { action: 'cancelPreview', dealId },
        ),
      });
      const result = await res.json();
      if (!res.ok) {
        const errors: Record<string, string> = {
          commission: t(
            'Сначала проверьте комиссию и зарегистрируйте её сторно.',
            'Review and reverse the commission first.',
          ),
          duplicate: t(
            'Этот документ уже использован.',
            'This reference is already in use.',
          ),
          balance: t(
            'Проверьте договор и график взносов. Суммы должны совпадать.',
            'Review the contract and instalment totals.',
          ),
        };
        throw Error(
          errors[result.error] ||
            t(
              'Обновите сделку и проверьте квартиру, документы и права покупателя.',
              'Refresh and review the unit, evidence and buyer access.',
            ),
        );
      }
      if (review) {
        setReview(null);
        await reload();
      } else setReview(result);
    } catch (e) {
      setReview(null);
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setConfirmed(false);
    }
  }
  return (
    <details className="border rounded-card p-3 text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('Расторжение договора', 'Contract cancellation')}
      </summary>
      <p>
        {t(
          'Для уже оформленного расторжения. Система не переводит деньги. Подтверждайте только после проверки документов и полного возврата.',
          'For a signed cancellation only. No money will move. Confirm only after reviewing the documents and the full refund.',
        )}
      </p>
      {review && (
        <fieldset disabled={busy} className="space-y-2 min-w-0">
          <p className="break-all">
            {t('Квартира вернётся в продажу', 'Unit to release')} ·{' '}
            {review.physicalId}
          </p>
          <p>
            {t('Оплачено', 'Paid')} · {(review.paid / 100).toFixed(2)} USD ·{' '}
            {t('Будущие платежи к отмене', 'Remaining payments to cancel')} ·{' '}
            {(review.remaining / 100).toFixed(2)} USD
          </p>
          <p>
            {review.access === 'revoke'
              ? t(
                  'Доступ к материалам собственников будет отозван.',
                  'Owner content access will be revoked.',
                )
              : t(
                  'Права по другим основаниям сохранятся.',
                  'Other access rights will be preserved.',
                )}
          </p>
          {review.paid > 0 && (
            <label className="block">
              {t('Фактически возвращено, USD', 'Amount refunded, USD')}
              <input
                className="block w-full p-2 border rounded"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          )}
          <label className="block">
            {t(
              'Номер документа о возврате или расторжении (от 4 знаков, латиница и цифры)',
              'Refund or cancellation reference (at least 4 Latin letters or digits)',
            )}
            <input
              className="block w-full p-2 border rounded"
              maxLength={128}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </label>
          <label className="block">
            {t('Основание расторжения', 'Cancellation reason')}
            <textarea
              className="block w-full p-2 border rounded"
              maxLength={240}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <label className="block">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{' '}
            {t(
              'Документы проверены. Задолженности перед покупателем нет. Квартиру можно выставить на продажу.',
              'Documents verified. Nothing is owed to the buyer. The unit may be relisted.',
            )}
          </label>
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        className="bg-danger text-white p-2 rounded disabled:opacity-50"
        disabled={busy || (!!review && !valid)}
        onClick={() => void run()}
      >
        {review
          ? t('Подтвердить расторжение', 'Confirm cancellation')
          : t('Сверить документы', 'Review records')}
      </button>
      {review && (
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setReview(null);
            setConfirmed(false);
          }}
          className="p-2"
        >
          {t('Назад', 'Back')}
        </button>
      )}
    </details>
  );
}
