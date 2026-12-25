import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useLanguage } from '../i18n';
import { authHeaders } from '../services/ledgerClient';
import { usePaymentRails } from '../services/paymentRails';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { formatThb } from '../domain/seasonRules';
import { paymentCode, transferAmount, type BankAccount } from '../domain/bankAccount';

type Instructions = { reference: string; amountUsd: number; amountThb: number | null; bank: BankAccount | null };

export function BankLines({ bank }: { bank: BankAccount }) {
  const { t } = useLanguage();
  return <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 [overflow-wrap:anywhere]">
    <dt className="text-muted">{t('Получатель', 'Beneficiary')}</dt><dd>{bank.accountName}</dd>
    <dt className="text-muted">{t('Банк', 'Bank')}</dt><dd>{bank.bankName}</dd>
    <dt className="text-muted">{t('Счёт', 'Account')}</dt><dd className="select-all">{bank.accountNumber}</dd>
    {bank.swiftCode && <><dt className="text-muted">SWIFT</dt><dd className="select-all">{bank.swiftCode}</dd></>}
  </dl>;
}

export const transferLabel = (bank: BankAccount | null, usd: number, thb: number | null) => {
  const due = transferAmount(bank, usd, thb ?? 0);
  return due.currency === 'THB' ? formatThb(due.value) : `${due.value} USD`;
};

/** How to pay an open invoice by hand. Stays in the cabinet until the transfer is confirmed. */
export default function PaymentInstructions({ sessionId, title }: { sessionId: string; title: string }) {
  const { t } = useLanguage();
  const rails = usePaymentRails();
  const [data, setData] = useState<Instructions | 'error'>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setData(undefined);
    void (async () => {
      try {
        const res = await fetch('/api/payments/instructions', {
          method: 'POST', signal: abort.signal,
          headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        });
        if (!res.ok) throw Error();
        const body = await res.json();
        if (!abort.signal.aborted) setData(body);
      } catch { if (!abort.signal.aborted) setData('error'); }
    })();
    return () => abort.abort();
  }, [sessionId, attempt]);

  const message = t(`Здравствуйте. Оплачиваю бронь «${title}». Код платежа ${paymentCode(sessionId)}. Чек приложу следующим сообщением.`,
    `Hello. I am paying for “${title}”. Payment code ${paymentCode(sessionId)}. The receipt follows.`);
  return <section aria-label={t('Как оплатить', 'How to pay')} className="space-y-3 rounded-card border border-line bg-white p-4 text-sm text-ink">
    <h4 className="font-semibold">{t('Как оплатить', 'How to pay')}</h4>
    {data === undefined && <p role="status" className="text-muted">{t('Загружаем счёт…', 'Loading invoice…')}</p>}
    {data === 'error' && <p role="alert">{t('Не удалось загрузить счёт.', 'Could not load the invoice.')}{' '}
      <button type="button" className="min-h-11 font-semibold underline" onClick={() => setAttempt((n) => n + 1)}>{t('Повторить', 'Try again')}</button></p>}
    {data && data !== 'error' && <>
      {rails.demo && <p role="alert">{t('Тестовый режим. Не переводите деньги.', 'Test mode. Do not send money.')}</p>}
      <p className="text-subhead font-semibold tabular-nums">{transferLabel(data.bank, data.amountUsd, data.amountThb)}</p>
      {data.bank ? <BankLines bank={data.bank} />
        : <p>{t('Напишите нам, и мы пришлём реквизиты или договоримся об оплате в кассе.', 'Message us for bank details or to pay at our desk.')}</p>}
      <p>{t('В назначении платежа укажите код', 'Put this code in the transfer note')} <code className="select-all [overflow-wrap:anywhere]">{paymentCode(data.reference)}</code></p>
      <p className="text-muted">{t('После перевода пришлите чек в WhatsApp. Мы сверим поступление и подтвердим бронь.', 'Send the receipt on WhatsApp. We check the transfer and confirm the booking.')}</p>
    </>}
    <a className="inline-flex min-h-11 items-center gap-2 rounded-ctl bg-brand px-4 font-semibold text-white" target="_blank" rel="noopener noreferrer" href={buildAdminWhatsAppUrl(message)}>
      <MessageCircle className="size-4" aria-hidden="true" />{t('Отправить чек в WhatsApp', 'Send receipt on WhatsApp')}
    </a>
  </section>;
}
