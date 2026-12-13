import {destinationZone} from '../domain/destinationClock';
import {AgentPayments87} from "./AgentPayments87";
import {CashCheck} from './CashCheck';
import {PropertyReview} from './PropertyReview';
import {JourneyDesk} from './Journey';
import React, { useState, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import {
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
const field = 'p-3 rounded-xl bg-white border text-sm max-w-full min-h-11';
type Go = (page: 'finance' | 'contracts' | 'costs' | 'developers') => void;
export default function BusinessResults({
  destination,
  go,
}: {
  destination: string;
  go: Go;
}) {
  const [data, set] = useState<Results>(),
    [error, say] = useState(''),
    [refresh, update] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    set(undefined);
    say('');
    async function load() {
      try {
        const r = await fetch(
          '/api/owner/results?destination=' + encodeURIComponent(destination),
          {
            headers: await authHeaders(),
            signal: ctl.signal,
            cache: 'no-store',
          },
        );
        if (!r.ok) throw Error();
        const x = await r.json();
        if (x.report.destination !== destination || x.report.currency !== 'USD')
          throw Error();
        results(x, '', '');
        if (!ctl.signal.aborted) set(x);
      } catch {
        if (!ctl.signal.aborted)
          say(
            'Не удалось подтвердить данные всех реестров. Проверьте подключение, доступ владельца и документы расходов.',
          );
      }
    }
    void load();
    return () => ctl.abort();
  }, [destination, refresh]);
  return (
    <section className="space-y-4 text-sm" aria-label="Отчёт собственника">
      <div className="flex justify-between flex-wrap gap-2 items-center">
        <p role="status">
          {error ||
            (data && data.report.destination === destination
              ? 'Состояние реестров на ' +
                new Date(data.report.asOf).toLocaleString('ru-RU', {
                  timeZone: destinationZone(destination),
                }) +
                ' · ' + destinationZone(destination)
              : 'Сверяем операции…')}
        </p>
        <button className={field} onClick={() => update((n) => n + 1)}>
          Обновить отчёт
        </button>
      </div>
      {data && data.report.destination === destination && (
        <><AgentPayments87 key={"agent-"+data.report.asOf} report={data.report} refresh={()=>update(n=>n+1)}/><CashCheck key={data.report.asOf} destination={destination}/><JourneyDesk key={data.report.asOf} data={data}/><PropertyReview data={data}/><Summary data={data} go={go} /></>
      )}
    </section>
  );
}
function Summary({ data, go }: { data: Results; go: Go }) {
  const [month, period] = useState(''),
    [model, filter] = useState<Model | ''>(''),
    [find, search] = useState('');
  const { offline, direct, sales } = data.report;
  const view = results(data, month, model);
  const match = (values: unknown[]) =>
    values.join(' ').toLowerCase().includes(find.trim().toLowerCase());
  const lines = view.lines.filter((r) =>
    match([
      r.id,
      r.orderId,
      r.contract?.title,
      r.contract?.counterparty,
      r.contract?.reference,
      r.assetId,
      r.partnerId,
    ]),
  );
  const costs = view.costs.filter((c) =>
    match([
      c.id,
      c.refId,
      c.contract?.title,
      c.contract?.counterparty,
      c.contract?.reference,
    ]),
  );
  const cash = [
    ['Подтверждено от клиентов', offline.receivedUsd],
    ['Возвращено клиентам', offline.refundedUsd],
    ['На удержании', offline.heldUsd],
    ['Выплачено исполнителям', offline.paidOutUsd],
    ['Осталось выплатить', offline.payableUsd],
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
            className="flex flex-col justify-between gap-3 p-4 rounded-2xl bg-mist border border-line text-muted"
          >
            <dt>{k}</dt>
            <dd className="text-xl font-bold text-ink break-words tabular-nums">{invoiceUsd(v)}</dd>
          </div>
        ))}
      </dl>
      <p>
        Оплата поставщику учитывается только в размере комиссии. Сумма сделки с
        недвижимостью в доход не входит. Банковский остаток здесь не
        рассчитывается.
      </p>
      {view.excluded > 0 && (
        <details className="bg-amber-50 rounded-xl p-3">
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
        <button
          className="underline"
          onClick={() => {
            period('');
            filter('');
            search('');
          }}
        >
          Сбросить
        </button>
      </div>
      <dl className="grid gap-4 sm:grid-cols-2 bg-brand text-white rounded-2xl p-5">
        {(
          [
            ['Начислено комиссий', view.income],
            ['Принято расходов', view.out],
            ['Разница до вознаграждений посредникам', view.margin],
            ['Начислено агентам и туроператорам', view.partnerExpense],
            ['После вознаграждений до налогов', view.afterPartners],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1 break-words [&_dd]:text-xl">
            <dt>{k}</dt>
            <dd className="font-semibold tabular-nums">
              {v===null?'Требуется сверка':invoiceUsd(v / 100)}
            </dd>
          </div>
        ))}
      </dl>
      <p>
        Предварительный результат по комиссиям. Включены одобренные и оплаченные
        расходы по дате документа. Месяц комиссии определяется датой признания в
        UTC. Сторно исключает исходное начисление. Доход собственника от аренды
        и стоимость актива отдельно не признаются. Вознаграждения посредников учитываются по месяцу начисления. Не дублируйте их в расходах. Для сверки движений по месяцам откройте отчёт сверки.
      </p>
      <p>
        Модель работы определяется действующим на дату операции договором. Общие
        расходы и записи без однозначного договора отнесены к группе «Без
        привязки».
      </p>
      <div className="flex flex-wrap gap-2">
        {(['contracts', 'costs', 'finance', 'developers'] as const).map((k) => (
          <button key={k} className={field} onClick={() => go(k)}>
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
      <p>Поиск меняет только расшифровку.</p>
      <details open={!!find || undefined}>
        <summary className="cursor-pointer py-3 font-semibold">
          Операции · {lines.length}
        </summary>
        <div className="max-h-96 overflow-auto">
          {lines.map((r) => (
            <div key={r.source + r.id} className="border-t py-3 break-words">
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
                ID записи · {r.id} · Заказ {r.orderId}
              </p>
              <p>
                {r.review
                  ? 'Требуется сверка'
                  : r.earned
                    ? 'Начислено ' + invoiceUsd(r.fee / 100)
                    : 'Без начисления'}
                {r.dueUsd > 0 && ' · Долг ' + invoiceUsd(r.dueUsd)}
                {r.payableUsd > 0 && ' · К выплате ' + invoiceUsd(r.payableUsd)}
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
            {c.state === 'paid' ? 'Оплачено' : 'Одобрено'} · {c.id}
          </p>
        ))}
      </details>
    </>
  );
}
