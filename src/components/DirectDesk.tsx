import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../i18n';
import { directRows, directAction } from '../services/directClient';
import type { DirectCommand, DirectOrder, DirectRole } from '../domain/direct';
import { balance, overdue, directCsv, directTotals, directReviews } from '../domain/directReport';
import DirectOrders from './DirectOrders';
import BankReconciliation from './BankReconciliation';

export default function DirectDesk({ role, account, historyView }: { historyView?:(rows:DirectOrder[],reset:()=>void)=>React.ReactNode; role: DirectRole; account?: string | null }) {
  const { t } = useLanguage();
  const [snapshot, setSnapshot] = useState<{ account: string; rows: DirectOrder[] }>();
  const [error, setError] = useState(false);
  const [month, setMonth] = useState('');
  const [filter, setFilter] = useState('');
  const [supplier, setSupplier] = useState('');
  const [search, setSearch] = useState('');
  const generation = useRef(0);
  async function reload() {
    if (!account) return;
    const n = ++generation.current;
    setError(false);
    // A refresh can fail for a moment (window focus on a busy server). Keep the orders already on
    // screen and try once more, so a supplier never loses the card they are working on.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const rows = await directRows(role);
        if (generation.current === n) setSnapshot({ account, rows });
        return;
      } catch {
        if (generation.current !== n) return;
        if (attempt === 0) await new Promise((done) => setTimeout(done, 1500));
      }
    }
    if (generation.current === n) {
      setSnapshot((old) => (old?.account === account ? old : undefined));
      setError(true);
    }
  }
  useEffect(() => {
    void reload();
    const refresh = () => void reload();
    window.addEventListener('direct-orders-changed', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      generation.current++;
      window.removeEventListener('direct-orders-changed', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [account, role]);
  const run = async (cmd: DirectCommand) => {
    if (!(await directAction(cmd)).ok) throw Error();
    await reload();
  };
  if (!account) return null;
  const rows = snapshot?.account === account ? snapshot.rows : undefined;
  const review = directReviews(rows ?? []);
  const selected = rows?.filter((r) => role !== 'admin' || !supplier || r.supplierId === supplier) ?? [];
  const summary = directTotals(selected, month, Date.now(), review);
  const visible = selected.filter((r) => {
    if (![r.id, r.supplierId, r.date, r.title].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
      return false;
    if (filter === 'late') return overdue(r);
    if (filter === 'due') return balance(r) > 0;
    if (filter === 'claim') return !!r.claim;
    if (filter === 'dispute') return !!r.dispute;
    if (filter === 'active') return !['cancelled', 'refunded', 'approved'].includes(r.status);
    return true;
  });
  const labels = {
    volume: t('Оборот принятых услуг', 'Accepted services'),
    earned: t('Начислено комиссии', 'Commission accrued'),
    collected: t('Получено платформой', 'Collected by platform'),
    returned: t('Возвраты поставщика', 'Supplier refunds'),
    outstanding: t('Остаток долга', 'Outstanding'),
    late: t('Из него просрочено', 'Of which overdue'),
    checking: t('Из него на сверке', 'Of which pending'),
  };
  const depositLabels = {
    depositHeld: t('У поставщиков сейчас', 'Currently held by suppliers'),
    depositReceived: t('Получено за период', 'Received in period'),
    depositRetained: t('Удержания за вычетом возвратов', 'Net deductions'),
    depositReturned: t('Возвращено за период', 'Returned in period'),
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([directCsv(selected, review)], { type: 'text/csv;charset=utf-8' }));
    a.download = 'supplier-commissions-usd.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const input = 'max-w-full border rounded-ctl bg-white p-2';
  return (
    <>
    {role==='buyer'&&historyView?.(selected,()=>{setFilter('');setSearch('');setMonth('')})}
    <section
      data-testid={'direct-' + role}
      className="rounded-card bg-white border border-line p-4 space-y-3 text-sm text-ink min-w-0"
    >
      <div className="flex flex-wrap gap-2 items-center">
        <h2 className="font-semibold mr-auto">{t('Прямые расчёты', 'Direct payments')}</h2>
        <button type="button" className="underline p-2" onClick={reload}>
          {t('Обновить заказы', 'Refresh orders')}
        </button>
      </div>
      {error && (
        <p role="alert">
          {rows
            ? t(
                'Не удалось обновить список. Показаны последние загруженные заказы.',
                'Could not refresh the list. Showing the orders loaded last.',
              )
            : t(
                'Заказы недоступны. Проверьте вход и обновите список.',
                'Orders unavailable. Check sign-in and refresh.',
              )}
        </p>
      )}
      {error && !rows ? null : !rows ? (
        <p>{t('Загружаем…', 'Loading…')}</p>
      ) : (
        <>
          {role !== 'buyer' && (
            <>
              <div className="flex flex-wrap gap-3 items-center">
                {role === 'admin' && (
                  <select
                    aria-label={t('Поставщик', 'Supplier')}
                    className={input}
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                  >
                    <option value="">{t('Все поставщики', 'All suppliers')}</option>
                    {Array.from(new Set(rows.map((r) => r.supplierId))).map((id) => (
                      <option key={id}>{id}</option>
                    ))}
                  </select>
                )}
                <label>
                  {t('Месяц UTC', 'UTC month')}{' '}
                  <input type="month" className={input} value={month} onChange={(e) => setMonth(e.target.value)} />
                </label>
                <button type="button" className="underline" onClick={() => setMonth('')}>
                  {t('Всё время', 'All time')}
                </button>
                <button type="button" className={input} onClick={download}>
                  {t('CSV за всё время', 'All-time CSV')}
                </button>
              </div>
              <p>
                {t(
                  'Месяц фильтрует оборот, начисления, поступления и возвраты по датам событий. Долги и заказы показаны на сегодня. Поиск меняет только список.',
                  'Month filters turnover, fees, receipts and refunds by event date. Balances are current. Search filters only the list.',
                )}
              </p>
              {summary.excluded > 0 && (
                <p role="alert">
                  {t('Итоги неполные. Исключено до сверки', 'Incomplete totals. Excluded for review')} ·{' '}
                  {summary.excluded}
                </p>
              )}
              <dl className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {Object.entries(labels).map(([k, label]) => (
                  <div key={k} className="bg-mist p-3 rounded-ctl">
                    <dt>{label}</dt>
                    <dd className="font-bold tabular-nums break-words">{(summary[k] / 100).toFixed(2)} USD</dd>
                  </div>
                ))}
              </dl>
              <section className="border-t pt-3 space-y-2">
                <h3 className="font-semibold">{t('Возвратные залоги', 'Refundable deposits')}</h3>
                <p>{t(
                  'Залоги хранятся у поставщика. Они исключены из оборота и комиссии. Остаток показан на сегодня.',
                  'Suppliers hold deposits. Turnover and fees exclude them. The balance is current.',
                )}</p>
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {Object.entries(depositLabels).map(([key, label]) => (
                    <div key={key} className="bg-mist rounded-ctl p-3">
                      <dt>{label}</dt>
                      <dd className="font-bold tabular-nums break-words">
                        {(summary[key as keyof typeof depositLabels] / 100).toFixed(2)} USD
                      </dd>
                    </div>
                  ))}
                </dl>
                {summary.depositMismatches > 0 && (
                  <details className="break-words text-ochre">
                    <summary className="cursor-pointer">
                      {t('Заказы с расхождениями по залогу за всё время', 'Orders with deposit discrepancies, all time')}
                      {' · '}{summary.depositMismatches}
                    </summary>
                    <ul>
                      {selected.filter(r => review.deposits.has(r)).map((r, i) => (
                        <li key={r.id + i}>{r.id} · {r.title}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            </>
          )}
          {role === 'admin' && <div key={account}><BankReconciliation rows={rows} month={month} /></div>}
          <div className="flex gap-2 flex-wrap">
            <input
              type="search"
              className={input}
              placeholder={t('Заказ, услуга или дата', 'Order, service or date')}
              aria-label={t('Найти прямой заказ', 'Search direct orders')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className={input}
              aria-label={t('Состояние заказа', 'Order state')}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">{t('Все заказы', 'All orders')}</option>
              <option value="active">{t('В работе', 'Open')}</option>
              <option value="dispute">{t('Споры', 'Disputes')}</option>
              {role !== 'buyer' && (
                <>
                  <option value="claim">{t('Сверка', 'Reconciliation')}</option>
                  <option value="due">{t('Есть долг', 'Outstanding')}</option>
                  <option value="late">{t('Просрочка', 'Overdue')}</option>
                </>
              )}
            </select>
          </div>
          <DirectOrders role={role} rows={visible.filter((r) => role === 'buyer' || !review.excluded.has(r))} run={run} />
        </>
      )}
    </section></>
  );
}
