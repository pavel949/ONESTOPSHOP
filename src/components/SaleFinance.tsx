import { askConfirm } from './ConfirmDialog';
import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';
import {
  saleCommissionUsd,
  type SaleFinanceReport,
} from '../domain/saleFinance';
import { saleHundredths } from '../domain/saleFinanceInput';
import { paymentReference } from '../domain/paymentReference';
import type { Deal } from '../types';

const endpoint = '/api/admin/sale-finance';
const field =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';
const button =
  'rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-white disabled:opacity-50';
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'code',
});

/** Admin-only. The buyer's payment schedule and purchase price are never platform income. */
export default function SaleFinance({ deal }: { deal?: Deal }) {
  const { t } = useLanguage();
  const [report, setReport] = useState<SaleFinanceReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState('');
  const [rate, setRate] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    (async () => {
      const response = await fetch(endpoint, {
        headers: await authHeaders(),
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error();
      const data: SaleFinanceReport = await response.json();
      if (
        !Array.isArray(data?.rows) ||
        ![
          data.netUsd,
          data.receivedUsd,
          data.reversedUsd,
          data.reviewCount,
        ].every(Number.isFinite)
      )
        throw new Error();
      if (!controller.signal.aborted) setReport(data);
    })().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [refresh]);

  const reload = () => {
    setReport(null);
    setRefresh((n) => n + 1);
  };
  const rows =
    report?.rows.filter((row) =>
      deal
        ? row.dealId === deal.id
        : [
            row.projectTitle,
            row.dealId,
            row.reference,
            row.reversalReference,
          ].some((s) => s?.toLowerCase().includes(query.trim().toLowerCase())),
    ) ?? [];
  const receipt = deal ? rows[0] : undefined;
  const reversing = receipt?.status === 'received';
  const rateBps = saleHundredths(rate);
  const agreedPriceUsd = deal?.agreedPriceUsd ?? 0;
  const commissionUsd = saleCommissionUsd(agreedPriceUsd, rateBps);
  const matches =
    commissionUsd > 0 && saleHundredths(amount) / 100 === commissionUsd;
  const valid =
    !!paymentReference(reference) &&
    (reversing ? reason.trim().length >= 5 : matches);

  async function submit() {
    if (!deal || !report || !valid || locked.current) return;
    const value = usd.format(receipt?.commissionUsd ?? commissionUsd);
    if (
      !(await askConfirm(
        reversing
          ? t(
              `Сторнировать комиссию на сумму ${value}? Изменится только запись в реестре. Деньги не будут переведены.`,
              `Reverse ${value} in the ledger? No transfer will be made.`,
            )
          : t(
              `Подтвердить поступление ${value} по банковской выписке?`,
              `Confirm receipt of ${value} against the statement?`,
            ),
      ))
    )
      return;
    locked.current = true;
    setPosting(true);
    setError('');
    try {
      const base = { dealId: deal.id, reference: paymentReference(reference) };
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          ...(await authHeaders()),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          reversing
            ? { ...base, action: 'reverse', reason: reason.trim() }
            : {
                ...base,
                action: 'receive',
                agreedPriceUsd,
                rateBps,
                commissionUsd,
              },
        ),
      });
      if (!response.ok || (await response.json()).ok !== true)
        throw new Error();
      setReference('');
      setReason('');
      setAmount('');
      setRate('');
    } catch {
      setError(
        t(
          'Не удалось подтвердить запись. Прежде чем повторить попытку, сверьте данные в реестре с ценой в договоре и номером операции в выписке.',
          'Entry unconfirmed. Check the ledger, contract price and transaction reference before retrying.',
        ),
      );
    } finally {
      reload();
      setPosting(false);
      locked.current = false;
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {t('Комиссии от продажи недвижимости', 'Property sale commissions')}
        </h3>
        <button
          type="button"
          className="px-2 py-2 underline"
          disabled={posting || (!report && !failed)}
          onClick={reload}
        >
          {t('Обновить', 'Refresh')}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!report ? (
        failed ? (
          <p role="alert">
            {t(
              'Не удалось загрузить реестр. Нажмите «Обновить».',
              'Ledger unavailable. Retry loading.',
            )}
          </p>
        ) : (
          <p role="status">{t('Загрузка реестра…', 'Loading ledger…')}</p>
        )
      ) : (
        <>
          {!deal && (
            <>
              <p>
                {t(
                  'В реестре собраны комиссии по всем регионам за всё время. Платежи за покупку недвижимости и счета за аренду здесь не учитываются.',
                  'All regions, all time. Excludes buyer instalments and rental invoices.',
                )}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  [t('Поступило', 'Received'), report.receivedUsd],
                  [t('Сторнировано', 'Reversed'), report.reversedUsd],
                  [t('Итого', 'Net'), report.netUsd],
                ].map(([label, n]) => (
                  <div key={label} className="rounded-lg bg-slate-50 p-3">
                    {label}
                    <strong className="block">{usd.format(Number(n))}</strong>
                  </div>
                ))}
              </div>
              {report.reviewCount > 0 && (
                <p role="alert">
                  {t('Требуют сверки', 'Require review')} · {report.reviewCount}
                </p>
              )}
              <label className="block">
                {t(
                  'Поиск по проекту, сделке или операции. Итоги рассчитаны по всему реестру.',
                  'Search project, deal or reference. Totals remain global.',
                )}
                <input
                  type="search"
                  className={field}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              {!rows.length && (
                <p>
                  {t(
                    'Записей нет. Чтобы подтвердить поступление комиссии, выберите закрытую сделку в разделе «Застройщики и сделки».',
                    'No entries. Open a closed deal in Developers & Deals to confirm a commission.',
                  )}
                </p>
              )}
            </>
          )}
          {rows.map((row) => (
            <article
              key={row.dealId}
              className="rounded-lg bg-slate-50 p-3 break-words"
            >
              <strong>
                {row.projectTitle} · {row.dealId}
              </strong>
              <p>
                {usd.format(row.agreedPriceUsd)} × {row.rateBps / 100}% ·{' '}
                {usd.format(row.commissionUsd)}
              </p>
              <p>
                {t('Получено', 'Received')} · {row.reference} · {row.receivedAt}
              </p>
              {row.status === 'reversed' && (
                <p>
                  {t('Сторно', 'Reversal')} · {row.reversalReference} ·{' '}
                  {row.reversedAt}
                </p>
              )}
              {row.needsReview && (
                <strong>{t('Требуется сверка', 'Requires review')}</strong>
              )}
            </article>
          ))}
          {deal &&
            deal.stage === 'closed' &&
            !receipt?.needsReview &&
            (!receipt || reversing) &&
            (!receipt && !agreedPriceUsd ? (
              <p role="alert">
                {t(
                  'Согласованная цена не указана. Сверьте её с договором.',
                  'Missing agreed price. Review the contract.',
                )}
              </p>
            ) : (
              <form
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                {reversing ? (
                  <label className="block">
                    {t(
                      'Причина сторно, не менее 5 символов',
                      'Reversal reason, at least 5 characters',
                    )}
                    <input
                      required
                      minLength={5}
                      maxLength={240}
                      className={field}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                ) : (
                  <>
                    <p>
                      {t('Цена договора', 'Contract price')} ·{' '}
                      {usd.format(agreedPriceUsd)}
                    </p>
                    <label className="block">
                      {t('Комиссия по договору, %', 'Contract commission, %')}
                      <input
                        required
                        inputMode="decimal"
                        className={field}
                        value={rate}
                        onChange={(e) => setRate(e.target.value)}
                      />
                    </label>
                    <p>
                      {t('Ожидаемая комиссия', 'Expected commission')} ·{' '}
                      {commissionUsd ? usd.format(commissionUsd) : '—'}
                    </p>
                    <label className="block">
                      {t(
                        'Фактически получено платформой, USD',
                        'Actual amount received by platform, USD',
                      )}
                      <input
                        required
                        inputMode="decimal"
                        className={field}
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                      />
                    </label>
                    {amount && !matches && (
                      <p role="alert">
                        {t(
                          'Укажите точную сумму комиссии по договору, включая центы.',
                          'The amount must match the commission to the cent.',
                        )}
                      </p>
                    )}
                  </>
                )}
                <label className="block">
                  {t(
                    'Номер операции по выписке, 4–128 символов, латиница и цифры',
                    'Statement reference, 4–128 characters, Latin letters and numbers',
                  )}
                  <input
                    required
                    maxLength={128}
                    className={field}
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <button
                  type="submit"
                  className={button}
                  disabled={!valid || posting}
                >
                  {reversing
                    ? t('Сторнировать запись', 'Reverse entry')
                    : t(
                        'Подтвердить получение комиссии',
                        'Confirm commission receipt',
                      )}
                </button>
              </form>
            ))}
        </>
      )}
    </section>
  );
}
