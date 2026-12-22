import {UnitEconomics} from "./UnitEconomics"
import {
  ownerBreakdown,
  loadOwnerSnapshot,
  ownerState,
  paymentFlags,
  paymentLabels,
  checkOwnerReport,
  type PaymentFilter,
} from '../domain/ownerFinance';
import { destinationZone } from '../domain/destinationClock';
import { AgentPayments87 } from './AgentPayments';
import { CashCheck } from './CashCheck';
import { PropertyReview } from './PropertyReview';
import { JourneyDesk } from './Journey';
import React, { useState, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import {
  reconcile,
  results,
  models,
  type Model,
  type Results,
} from '../domain/businessResults';
import { groups } from './BusinessCosts';
import { invoiceUsd } from '../domain/financialSummary';
import { ArrowUpRight } from 'lucide-react';
const channels = {
  offline: 'Оплата платформе',
  direct: 'Оплата поставщику',
  sale: 'Продажа недвижимости',
};
const field = 'p-3 rounded-ctl bg-white border text-sm max-w-full min-h-11';
type Go = (page: 'customers' | 'crm' | 'finance' | 'contracts' | 'costs' | 'developers') => void;
export default function BusinessResults({
  destination,
  go,
}: {
  destination: string;
  go: Go;
}) {
  return <OwnerRegion key={destination} destination={destination} go={go} />;
}
function OwnerRegion({
  destination,
  go,
}: {
  destination: string;
  go: Go;
  key?: string;
}) {
  const [data, set] = useState<Results>(),
    [error, say] = useState(''),
    [refresh, update] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    set(undefined);
    say('');
    void loadOwnerSnapshot(
      destination,
      ctl.signal,
      async () =>
        fetch(
          '/api/owner/results?destination=' + encodeURIComponent(destination),
          {
            headers: await authHeaders(),
            signal: ctl.signal,
            cache: 'no-store',
          },
        ),
      set,
      say,
    );
    return () => ctl.abort();
  }, [destination, refresh]);
  const state = ownerState(data, destination, error);
  const reload = () => {
    set(undefined);
    say('');
    update((n) => n + 1);
  };
  return (
    <section className="space-y-4 text-sm" aria-label="Отчёт собственника">
      <div className="flex justify-between flex-wrap gap-2 items-center">
        <p role={error ? 'alert' : 'status'}>
          {error ||
            (data && data.report.destination === destination
              ? 'Состояние реестров на ' +
                new Date(data.report.asOf).toLocaleString('ru-RU', {
                  timeZone: destinationZone(destination),
                }) +
                ' · ' +
                destinationZone(destination)
              : 'Сверяем операции…')}
        </p>
        <button
          type="button"
          className={field}
          disabled={state === 'loading'}
          onClick={reload}
        >
          Обновить отчёт
        </button>
      </div>
      {state === 'empty' && (
        <p role="status" className="rounded-card bg-mist p-4">
          В выбранном регионе пока нет финансовых операций и расходов. Данные
          появятся после регистрации первых документов.
        </p>
      )}
      {data && state !== 'error' && state !== 'loading' && (
        <>
          <AgentPayments87
            key={'agent-' + data.report.asOf}
            report={data.report}
            refresh={reload}
          />
          <CashCheck key={data.report.asOf} destination={destination} />
          <JourneyDesk key={data.report.asOf} data={data} />
          <PropertyReview data={data} />
          <Summary data={data} go={go} />
        </>
      )}
    </section>
  );
}
function Summary({ data, go }: { data: Results; go: Go }) {
  const [month, period] = useState(''),
    [model, filter] = useState<Model | ''>(''),
    [find, search] = useState(''),
    [flag, selectFlag] = useState<PaymentFilter | ''>('');
  const [cashLimit,showCash]=useState(30)
  const payout = checkOwnerReport(data.report, data.report.destination);
  const { offline, direct, sales } = data.report;
  const view = results(data, month, model);
  const [orderId, setOrderId] = useState('');
  const journal = reconcile(view.journal, orderId);
  const { lines, costs } = ownerBreakdown(view, data.report.asOf, find, flag);
  const cash = [
    ['Подтверждено от клиентов', offline.receivedUsd],
    ['Возвращено клиентам', offline.refundedUsd],
    ['На удержании', offline.heldUsd],
    ['Выплачено исполнителям', offline.paidOutUsd],
    ['К выплате без приостановленных сумм', payout.available],
    ['Выплаты приостановлены', payout.blocked],
    ['Получено комиссий от поставщиков', direct.collectedUsd],
    ['Долг поставщиков', direct.dueUsd],
    ['В том числе просрочено', direct.overdueUsd],
    ['Комиссии с продаж после сторно', sales.netUsd],
    [
      'Оплачено расходов бизнеса',
      data.costs
        .filter((c) => c.state === 'paid')
        .reduce((n, c) => n + c.amountCents, 0) / 100,
    ],
  ] as const;
  return (
    <>
      <h3 className="font-semibold text-lg">Расчёты по региону · всё время</h3>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cash.map(([k, v]) => (
          <div
            key={k}
            className="flex flex-col justify-between gap-3 p-4 rounded-card bg-mist border border-line text-muted"
          >
            <dt>{k}</dt>
            <dd className="text-xl font-bold text-ink break-words tabular-nums">
              {invoiceUsd(v)}
            </dd>
          </div>
        ))}
      </dl>
      <p>
        Оплата поставщику учитывается только в размере комиссии. Сумма сделки с
        недвижимостью в доход не входит. Банковский остаток здесь не
        рассчитывается.
      </p>
      {view.excluded > 0 && (
        <details className="bg-ochre-50 rounded-card p-3">
          <summary>Требуется сверка · {view.excluded}</summary>
          <p>
            Без подтверждённого региона во всей базе —{' '}
            {data.report.unassignedCount}. Эти операции не включены в
            региональные суммы. Записи с ошибкой доказательств исключены. Без
            даты начисления доступен только расчёт за всё время.
          </p>
          {view.failures.map((r) => (
            <div key={r.source + r.id} className="break-all">
              {channels[r.source]} · {r.id} ·{' '}
              {r.review ? 'Проверить документы' : 'Нет даты'}
            </div>
          ))}
        </details>
      )}
      <h3 className="text-lg font-semibold">Начисления и расходы</h3>
      <div className="flex flex-wrap gap-2">
        <label>
          Месяц
          <input
            className={field + ' block'}
            type="month"
            value={month}
            onChange={(e) => period(e.target.value)}
          />
        </label>
        <label className="min-w-0">
          Модель работы
          <select
            className={field + ' block'}
            value={model}
            onChange={(e) => filter(e.target.value as Model | '')}
          >
            <option value="">Все модели</option>
            {Object.entries(models).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button type="button"
          className="underline"
          onClick={() => {
            period('');
            filter('');
            search('');
            selectFlag('');
          setOrderId('');
          }}
        >
          Сбросить
        </button>
      </div>
      <section className="space-y-2 rounded-card border border-line p-4">
        <h4 className="text-lg font-semibold">Движение по заказам · {month||'всё время'} · UTC</h4>
        <p>По дате операции. Включены подтверждённые ручные платежи, сборы комиссий и расчёты по сделкам. Платежи картой и расходы бизнеса сюда не входят.</p>
        {view.excluded>0&&<p role="status">Есть записи для сверки. Итог может быть неполным.</p>}
        <label className="block">Сверка по заказу
          <input className={field+' w-full'} type="search" value={orderId}
            onChange={e=>{setOrderId(e.target.value);showCash(30)}}
            placeholder="Точный ID или источник:ID · только для сверки"/>
        </label>
        {view.missingEvidence.length>0&&<p role="alert" className="break-words">Отчёт неполный. Проверьте даты и суммы сторно по заказам за всё время · {view.missingEvidence.join(', ')}</p>}
        <p>Начислено {invoiceUsd(journal.accrued/100)} · Сторно {invoiceUsd(journal.credits/100)} · Комиссия за период {invoiceUsd(journal.earned/100)}</p>
        <p>Поступления {invoiceUsd(journal.inflow/100)} · Списания {invoiceUsd(journal.outflow/100)} · Разница {invoiceUsd(journal.net/100)}</p>
        {!journal.events.length&&<p role="status">За этот период операций не найдено.</p>}
        <details open={orderId.trim()!==''}>
          <summary className="cursor-pointer min-h-11">Операции за период · {journal.events.length}</summary>
          {journal.events.slice(0,cashLimit).map((e,i)=><p key={i} className="break-words py-2">
            {e.day} · {{accrual:'Начисление комиссии',feeCredit:'Уменьшение комиссии',receipt:'Оплата гостя',refund:'Возврат гостю',payout:'Выплата поставщику',recovery:'Возмещение от поставщика',collection:'Комиссия поставщика',sale:'Комиссия сделки',reversal:'Возврат комиссии по сделке'}[e.category]} · {invoiceUsd(e.amount/100)} · {e.order}
          </p>)}
          {cashLimit<journal.events.length&&<button className="min-h-11 underline" type="button" onClick={()=>showCash(n=>n+30)}>Показать ещё</button>}
        </details>
      </section>
      <UnitEconomics key={month+model+data.report.asOf} data={data} month={month} model={model} go={go}/>
      <dl className="grid gap-4 sm:grid-cols-2 bg-brand text-white rounded-card p-5">
        {(
          [
            ['Комиссии по заказам периода с учётом всех сторно', view.income],
            ['Принято расходов', view.out],
            ['Разница до вознаграждений посредникам', view.margin],
            ['Начислено агентам и туроператорам', view.partnerExpense],
            ['После вознаграждений до налогов', view.afterPartners],
          ] as const
        ).map(([k, v]) => (
          <div
            key={k}
            className="flex flex-col gap-1 break-words [&_dd]:text-xl"
          >
            <dt>{k}</dt>
            <dd className="font-semibold tabular-nums">
              {v === null ? 'Требуется сверка' : invoiceUsd(v / 100)}
            </dd>
          </div>
        ))}
      </dl>
      <p>
        Предварительный результат по комиссиям. Включены одобренные и оплаченные
        расходы по дате документа. Месяц комиссии определяется датой признания в
        UTC. Сторно исключает исходное начисление. Доход собственника от аренды
        и стоимость актива отдельно не признаются. Вознаграждения посредников
        учитываются по месяцу начисления. Не дублируйте их в расходах. Для
        сверки движений по месяцам откройте отчёт сверки.
      </p>
      <p>
        Модель работы определяется действующим на дату операции договором. Общие
        расходы и записи без однозначного договора отнесены к группе «Без
        привязки».
      </p>
      <div className="flex flex-wrap gap-2">
        {(['contracts', 'costs', 'finance', 'developers'] as const).map((k) => (
          <button type="button" key={k} className={field} onClick={() => go(k)}>
            {
              {
                contracts: 'Договоры',
                costs: 'Расходы',
                finance: 'Сверка оплат',
                developers: 'Сделки',
              }[k]
            }{' '}
            <ArrowUpRight size={14} className="inline" />
          </button>
        ))}
      </div>
      <input
        className={field + ' w-full'}
        type="search"
        aria-label="Поиск по расшифровке"
        placeholder="ID, объект, контрагент или договор"
        value={find}
        onChange={(e) => search(e.target.value)}
      />
      <label className="block">
        Состояние операции
        <select
          className={field + ' block'}
          value={flag}
          onChange={(e) => selectFlag(e.target.value as PaymentFilter | '')}
        >
          <option value="">Все операции</option>
          {Object.entries(paymentLabels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <p>
        Для точной сверки скопируйте ID вместе с названием реестра, например
        bookings/123. Поиск и состояние меняют только расшифровку. Для поиска
        споров и возвратов без даты начисления сбросьте месяц.
      </p>
      {!lines.length && (
        <p role="status">По выбранным условиям операций нет.</p>
      )}
      <details open={!!find || !!flag || undefined}>
        <summary className="cursor-pointer py-3 font-semibold">
          Операции · {lines.length}
        </summary>
        <div className="max-h-96 overflow-auto">
          {lines.map((r) => (
            <div
              key={r.source + r.id}
              className="border-t py-3 [overflow-wrap:anywhere]"
            >
              <b>
                {channels[r.source]} ·{' '}
                {r.contract?.title ?? r.assetId ?? models.unmatched}
              </b>
              <p>
                {r.date ?? 'Дата не указана'} · {models[r.mode]} ·{' '}
                {r.contract &&
                  r.contract.counterparty +
                    ' · ' +
                    r.contract.reference +
                    ' v' +
                    r.contract.revision}
              </p>
              <p>
                ID операции · {r.source}/{r.id} · Заказ · {r.orderSource}/
                {r.orderId || '—'}
              </p>
              {!r.review && (
                <>
                  {paymentFlags(r, data.report.asOf).dispute && (
                    <p className="text-ochre">
                      Открыт спор. Проверьте заказ до расчёта.
                    </p>
                  )}
                  {!!r.heldUsd && <p>На удержании · {invoiceUsd(r.heldUsd)}</p>}
                  {!!r.receivedUsd && (
                    <p>
                      {r.source === 'offline'
                        ? 'Получено от клиента'
                        : 'Получено комиссии'}{' '}
                      · {invoiceUsd(r.receivedUsd)}
                    </p>
                  )}
                  {!!r.paidOutUsd && (
                    <p>Перечислено · {invoiceUsd(r.paidOutUsd)}</p>
                  )}
                  {!!r.refundedUsd && (
                    <p>
                      {r.source === 'sale'
                        ? 'Сторно комиссии'
                        : 'Возвращено клиенту'}{' '}
                      · {invoiceUsd(r.refundedUsd)}
                    </p>
                  )}
                  {r.source === 'direct' && r.state === 'refunded' && (
                    <p>
                      Возврат оформил поставщик. Сумма не входит в выплаты
                      платформы.
                    </p>
                  )}
                  {r.dueAt && r.dueUsd > 0 && (
                    <p>
                      {paymentFlags(r, data.report.asOf).overdue
                        ? 'Просрочено'
                        : 'Срок оплаты'}{' '}
                      ·{' '}
                      {new Date(r.dueAt).toLocaleString('ru-RU', {
                        timeZone: destinationZone(data.report.destination),
                      })}{' '}
                      · {destinationZone(data.report.destination)}
                    </p>
                  )}
                </>
              )}
              <p>
                {r.review
                  ? 'Требуется сверка'
                  : r.earned
                    ? 'Начислено ' + invoiceUsd(r.fee / 100)
                    : 'Без начисления'}
                {r.dueUsd > 0 && ' · Долг ' + invoiceUsd(r.dueUsd)}
                {r.payableUsd > 0 &&
                  (r.payoutBlocked
                    ? ' · Выплата приостановлена '
                    : ' · К выплате ') + invoiceUsd(r.payableUsd)}
              </p>
            </div>
          ))}
        </div>
      </details>
      <details open={!!find || undefined}>
        <summary className="cursor-pointer py-3 font-semibold">
          Расходы · {costs.length}
        </summary>
        {costs.map((c) => (
          <p key={c.id} className="border-t py-3 break-all">
            {c.date} · {groups[c.category as keyof typeof groups] ?? c.category}{' '}
            · {c.contract?.reference ?? c.refId} ·{' '}
            {invoiceUsd(c.amountCents / 100)} ·{' '}
            {c.state === 'paid' ? 'Оплачено' : 'Одобрено'} · cost/{c.id}
            {c.refId && (
              <>
                {' '}
                · Связь · {c.source}/{c.refId}
              </>
            )}
          </p>
        ))}
      </details>
    </>
  );
}
