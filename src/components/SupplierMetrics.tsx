import { useState } from 'react';
import { useLanguage } from '../i18n';
import { supplierMetrics, type SupplierData } from '../domain/supplierMetrics';
import { invoiceUsd } from '../domain/financialSummary';

export default function SupplierMetrics(props: SupplierData) {
  const { t } = useLanguage();
  const [selection, setSelection] = useState('');
  const m = supplierMetrics(props, selection);
  if (!m.listings.length) return null;
  const rows = [
    [t('Одобрено', 'Approved'), m.approved], [t('На проверке', 'Pending review'), m.pending],
    [t('Отклонено', 'Rejected'), m.rejected], [t('Открытые заказы', 'Open orders'), m.open],
    [t('Завершённые заказы', 'Completed orders'), m.completed], [t('Отменённые заказы', 'Cancelled orders'), m.cancelled],
    [t('Оплачено по счетам', 'Paid invoices'), invoiceUsd(m.paid)],
    [t('Удержанная комиссия', 'Commission on paid invoices'), invoiceUsd(m.commission)],
    [t('Начислено мне', 'My earnings'), invoiceUsd(m.payable)],
    [t('Оплачено, к перечислению', 'Paid, not yet released'), invoiceUsd(m.escrow)], [t('К оплате клиентом', 'Unpaid invoices'), invoiceUsd(m.unpaid)],
    [t('Возвращено', 'Refunded'), invoiceUsd(m.refunded)],
  ];
  return <details className="col-span-full min-w-0 rounded-card border border-line bg-white p-4 text-ink">
    <summary className="cursor-pointer font-semibold">{t('Мои предложения и расчёты', 'My listings and earnings')} · {props.destinationId}</summary>
    <select aria-label={t('Выбор предложения', 'Select listing')} className="my-3 w-full rounded-ctl border p-2" value={m.active} onChange={e => setSelection(e.target.value)}>
      <option value="">{t('Все мои предложения', 'All my listings')}</option>
      {m.listings.map(l => <option key={l.key} value={l.key}>{l.title} · {l.key}</option>)}
    </select>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {rows.map(([label, value]) => <div key={label} className="break-words"><dt className="text-sm text-muted">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
    </dl>
    {!!m.unreconciled && <p className="mt-3 text-sm text-ochre">{t('Заказы вне денежных итогов до сверки', 'Orders excluded from amounts pending reconciliation')}: {m.unreconciled}</p>}
    <p className="mt-3 text-sm text-muted">{t('По загруженным предложениям и заказам платформы. Прямые сделки учитываются отдельно. Начисления не подтверждают перевод на счёт.', 'Based on loaded listings and platform orders. Direct deals are separate. Earnings do not confirm a bank transfer.')}</p>
  </details>;
}
