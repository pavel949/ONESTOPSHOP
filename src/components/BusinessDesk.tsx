import { useLanguage } from '../i18n';
import { askConfirm } from './ConfirmDialog';
import {CrmOverview,type CrmEntry} from './CrmOverview';
import LaunchStatus from './LaunchStatus';
import {addDaysToIso} from '../utils/pricingCalendar';
import DailyInbox, { type QuickReply } from './DailyInbox';
import React, { useState, useEffect } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  financialSummary, netPaidUsd,
  invoicePeriod,
  invoiceUsd,
  reportableInvoice,
  needsCalendarReview,
} from '../domain/financialSummary';
import { hostEvent } from '../domain/HostSchedule';
import { destinationDay } from '../domain/destinationClock';
import type {
  BookingRecord,
  Invoice,
  CustomerEnquiry,
  EmergencyRequest,
  PropertyComplex,
  StayListing,
  CharterListing,
  InvestmentProperty,
  PartnerAccount,
} from '../types';
import { authHeaders } from '../services/ledgerClient';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
  Inbox,
  ShieldCheck,
  Wallet,
} from 'lucide-react';

const button =
  'rounded-ctl border border-line bg-white min-h-11 p-3 text-left hover:border-brand text-sm font-medium';
type Target =
  | 'tasks'
  | 'contracts'
  | 'costs'
  | 'results'
  | 'signals'
  | 'dispatch'
  | 'admin'
  | 'partners'
  | 'commissions'
  | 'owner'
  | 'provider'
  | 'verticals'
  | 'finance'
  | 'crm'
  | 'portfolio'
  | 'access'
  | 'customers'
  | 'developers';
type Assets = {
  destination: string;
  propertyComplexes: PropertyComplex[];
  stays: StayListing[];
  charters: CharterListing[];
  properties: InvestmentProperty[];
};
const modes = {
  unknown: 'Не указан',
  owned: 'Собственный объект',
  managed: 'В управлении',
  partner: 'Предложение партнёра',
};
type Mode = keyof typeof modes;
type Mark = { mode: Mode; updatedAt: { toMillis(): number } };
export function Portfolio({
  destination,
  propertyComplexes,
  stays,
  charters,
  properties,
  uid,
}: Assets & { uid: string; key?: string }) {
  const [marks, set] = useState<Record<string, Mark>>({});
  const [ready, mark] = useState(false),
    [error, note] = useState(''),
    [busy, lock] = useState(false);
  const [term, search] = useState(''),
    [filter, choose] = useState(''),
    [size, limit] = useState(25);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(db, 'portfolioAssignments'),
          where('destinationId', '==', destination),
        ),
        { includeMetadataChanges: true },
        (s) => {
          const ok = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
          mark(ok);
          if (ok)
            set(
              Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Mark])),
            );
        },
        () => {
          mark(false);
          note('Не удалось загрузить данные. Проверьте права доступа.');
        },
      ),
    [destination],
  );
  const assets = Object.entries({
    properties: propertyComplexes,
    stays,
    charters,
    investmentProperties: properties,
  }).flatMap(([source, list]) =>
    list
      .filter((a) => a.destinationId === destination)
      .map((a) => {
        const id = source + '_' + a.id;
        const title = a.title;
        return {
          id,
          source,
          assetId: a.id,
          title,
          mode: marks[id]?.mode ?? 'unknown',
          team: 'managedByTeam' in a && a.managedByTeam,
        };
      }),
  );
  const shown = assets.filter(
    (a) =>
      (!filter || filter === a.mode) &&
      [a.title, a.id]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  async function change(a: (typeof assets)[number], mode: Mode) {
    if (
      !ready ||
      busy ||
      !(await askConfirm(
        'Изменить тип работы с объектом «' +
          a.title +
          '» на «' +
          modes[mode] +
          '»?',
      ))
    )
      return;
    lock(true);
    note('');
    try {
      const ref = doc(db, 'portfolioAssignments', a.id);
      await runTransaction(db, async (tx) => {
        const row = await tx.get(ref);
        if (
          row.data()?.updatedAt.toMillis() !== marks[a.id]?.updatedAt.toMillis()
        )
          throw Error('stale');
        tx.set(ref, {
          mode,
          source: a.source,
          assetId: a.assetId,
          destinationId: destination,
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      });
      note('Изменения сохранены.');
    } catch {
      note(
        'Не удалось сохранить. Проверьте последнюю версию и повторите попытку.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <section className="space-y-4 text-sm">
      <p>
        Записи каталога могут относиться к одному физическому объекту. Тип
        работы используется для внутреннего учёта. Права, комиссии и получатель
        оплаты остаются прежними.
      </p>
      <input
        type="search"
        aria-label="Найти объект"
        placeholder="Название или ID"
        className="w-full p-3 border rounded-ctl"
        value={term}
        onChange={(e) => search(e.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        {['', ...Object.keys(modes)].map((k) => (
          <button type="button"
            key={k}
            aria-pressed={filter === k}
            className={button + ' aria-pressed:bg-brand-50'}
            onClick={() => choose(k)}
          >
            {modes[k as Mode] ?? 'Все записи'} ·{' '}
            {ready ? assets.filter((a) => !k || a.mode === k).length : '…'}
          </button>
        ))}
      </div>
      <p role="status">
        {error ||
          (!ready ? 'Обновляем данные…' : 'Найдено записей — ' + shown.length)}
      </p>
      {shown.slice(0, size).map((a) => (
        <div
          key={a.id}
          className="flex flex-wrap justify-between gap-3 border-b pb-3"
        >
          <div className="min-w-0 break-all">
            <b>{a.title}</b>
            <div>{a.id}</div>
            {a.team && <small>В карточке указано управление командой</small>}
          </div>
          <select
            disabled={!ready || busy}
            aria-label={'Тип работы · ' + a.title}
            value={a.mode}
            className={button + ' max-w-full'}
            onChange={(e) => change(a, e.target.value as Mode)}
          >
            {Object.entries(modes).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      ))}
      {size < shown.length && (
        <button type="button" className={button} onClick={() => limit(size + 25)}>
          Показать ещё
        </button>
      )}
    </section>
  );
}
export function Operations({
  enterCrm,
  reply,
  uid,
  destination,
  go,
  bookings,
  openStay,
  reviewCount,
  invoices,
  enquiries,
  emergencyRequests,
  partnerAccounts,
  pending,
  ready,
  owner,
  settings,
}: {
  destination: string;
  reply?: QuickReply;
  uid: string;
  enterCrm:(entry:CrmEntry)=>void;
  go: (s: Target) => void;
  bookings: BookingRecord[];
  reviewCount?:number;
  openStay:(booking:BookingRecord)=>void;
  invoices: Invoice[];
  enquiries: CustomerEnquiry[];
  emergencyRequests: EmergencyRequest[];
  partnerAccounts: PartnerAccount[];
  pending: number;
  ready: boolean;
  owner: boolean;
  settings: () => void;
}) {
  const {t}=useLanguage();
  const today = destinationDay(destination);
  const [day, date] = useState(today),
    [month, period] = useState('');
  const local = (x: { destinationId: string }) =>
    x.destinationId === destination;
  const queue = bookings.filter(local);
  const events = queue
    .filter((b) => ['active', 'escrow'].includes(b.status))
    .flatMap((b) =>
      hostEvent(b, day, 'arrival') && !b.arrivedAt
        ? [{ b, event: 'Заезд' }]
        : hostEvent(b, day, 'departure') && !b.departedAt
          ? [{ b, event: 'Выезд' }]
          : [],
    );
  const bills = invoices.filter(local);
  const paid = bills.filter((i) => reportableInvoice(i) && i.status === 'paid');
  const selected = paid.filter(
    (i) => !month || invoicePeriod(i, 'paidAtText') === month,
  );
  const totals = financialSummary(selected);
  const missing = paid.filter((i) => !invoicePeriod(i, 'paidAtText')).length;
  const invalid = bills.filter((i) => !reportableInvoice(i)).length;
  const jobs: [string, number, Target][] = [
    [
      t('Экстренные обращения','Emergency requests'),
      emergencyRequests
        .filter(local)
        .filter((e) => ['new', 'dispatched', 'on_site'].includes(e.status))
        .length,
      'dispatch',
    ],
    [
      t('Новые обращения','New enquiries'),
      enquiries.filter(local).filter((e) => e.status === 'new').length,
      'crm',
    ],
    [
      t('Согласовать даты','Review booking dates'),
      reviewCount ?? queue.filter(needsCalendarReview).length,
      'commissions',
    ],
    [t('Проверить объявления','Review listings'), pending, 'admin'],
    [
      t('Заявки партнёров','Partner applications'),
      partnerAccounts.filter(local).filter((p) => p.status === 'pending')
        .length,
      'partners',
    ],
    [
      t('Сверить оплату переводом','Check incoming transfers'),
      bills.filter((i) => i.status === 'unpaid' && !i.cancelledAt &&
        ['bank_wire', 'manager_invoice'].includes(i.paymentMethod ?? '')).length,
      'finance',
    ],
    [
      t('Счета на проверке','Invoices for review'),
      bills.filter((i) => i.reviewRequired && !i.serviceReviewResolvedAt)
        .length,
      'finance',
    ],
  ];
  return (
    <section data-desk className="space-y-6 text-sm">
      {owner && <LaunchStatus/>}
      {!ready && (
        <p role="status" className="bg-ochre-50 p-3 rounded-card">
          {t('Данные ещё не подтверждены сервером. Итоги временно скрыты.','Waiting for server confirmation. Totals are temporarily hidden.')}
        </p>
      )}
      <div className="rounded-card bg-ink text-white p-4">
        <h3 className="text-lg font-semibold flex gap-2 items-center">
          <Inbox size={20} /> {t('Требуют внимания','Needs attention')}
        </h3>
        <div className="grid sm:grid-cols-2 gap-x-5 mt-2">
          {jobs.map(([caption, count, target], i) => (
            <button type="button"
              key={caption}
              className="border-t border-white/15 py-3 flex items-center gap-3 text-left hover:underline"
              onClick={() => target==='crm'?enterCrm('Новые'):go(target)}
            >
              <span
                className={
                  'rounded-ctl min-w-8 p-1 text-center font-semibold ' +
                  (ready && i === 0 && count
                    ? 'bg-danger-50 text-danger'
                    : 'bg-white/10')
                }
              >
                {ready ? count : '—'}
              </span>
              {caption}
              <ArrowUpRight size={16} className="ml-auto" />
            </button>
          ))}
        </div>
      </div>
      {ready && <CrmOverview destination={destination} today={today} rows={enquiries} open={enterCrm}/> }
      {ready && <DailyInbox key={JSON.stringify([destination, uid])} destination={destination} rows={enquiries} reply={reply} open={()=>go('admin')}/>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {(
          [
            ...(owner
              ? ['customers' as const, 'results' as const, 'signals' as const]
              : []),
            'tasks',
            'contracts',
            'costs',
            'portfolio',
            'verticals',
            'access',
          ] as const
        ).map((k) => (
          <button type="button" key={k} className={button} onClick={() => go(k)}>
            {
              {
                customers: 'Клиенты',
                results: 'Результат',
                signals: 'Спрос',
                tasks: 'Задания',
                contracts: 'Договоры',
                costs: 'Расходы',
                portfolio: 'Портфель',
                verticals: 'Каталоги',
                access: 'Сотрудники',
              }[k]
            }{' '}
            <ArrowUpRight className="inline" size={15} />
          </button>
        ))}
      </div>
      <div className="flex gap-3 flex-wrap items-center justify-between">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <CalendarDays size={20} />
          Заезды и выезды
        </h3>
        <input
          type="date"
          aria-label="Дата заездов и выездов"
          className={button}
          value={day}
          onChange={(e) => date(e.target.value || today)}
        />
        <div className="flex gap-2">
          {['Сегодня', 'Завтра'].map((label, i) => (
            <button type="button" key={label} className={button + ' aria-pressed:bg-brand-50'}
              aria-pressed={day === addDaysToIso(today, i)}
              onClick={() => date(addDaysToIso(today, i))}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {ready &&
        (!events.length ? (
          <p>На выбранную дату нет ожидаемых заездов и выездов.</p>
        ) : (
          events.map(({ b, event }) => (
            <button type="button"
              className={button + ' block w-full'}
              key={b.id}
              onClick={() => openStay(b)}
            >
              {event} · {b.stayTitle} · {b.clientName || b.unitId || b.id}{' '}
              <ArrowUpRight className="inline" size={15} />
            </button>
          ))
        ))}
      <div className="rounded-card border p-4 space-y-3">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <Wallet size={20} />
          Оплаченные счета
        </h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="month"
            aria-label="Месяц оплаты"
            className={button + ' max-w-full'}
            value={month}
            onChange={(e) => period(e.target.value)}
          />
          <button type="button" className="underline" onClick={() => period('')}>
            Всё время
          </button>
        </div>
        {!ready && <p role="status">Сверяем данные. Итоги появятся после синхронизации.</p>}
        {ready && (
          <>
            <dl>
              {(
                [
                  ['Оплачено за вычетом возвратов', totals.paid],
                  ['Комиссия платформы', totals.commission],
                  ['Начислено партнёрам', totals.payable],
                ] as const
              ).map(([name, value]) => (
                <div
                  className="flex flex-wrap justify-between gap-1 py-2"
                  key={name}
                >
                  <dt>{name}</dt>
                  <dd className="font-semibold tabular-nums">
                    {invoiceUsd(value)}
                  </dd>
                </div>
              ))}
            </dl>
            <p>
              Только счета со статусом «Оплачен». Офлайн-поступления и
              фактические выплаты сверяйте отдельно в финансах.
            </p>
            {(invalid > 0 || missing > 0) && (
              <p className="bg-ochre-50 p-2">
                Исключено некорректных счетов — {invalid}. Без даты оплаты —{' '}
                {missing}. Они учитываются только за всё время.
              </p>
            )}
            <details>
              <summary className="cursor-pointer">
                Счета в расчёте · {selected.length}
              </summary>
              <ul className="max-h-52 overflow-auto">
                {selected.map((i) => (
                  <li className="border-b py-2 break-words" key={i.id}>
                    {i.id} · {i.paidAtText || 'Без даты'} ·{' '}
                    {invoiceUsd(netPaidUsd(i))}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
        <button type="button"
          className="font-semibold text-brand underline"
          onClick={() => go('finance')}
        >
          Открыть финансовый реестр
        </button>
      </div>
      <button type="button"
        className={button + ' flex gap-2 items-center w-full'}
        onClick={settings}
      >
        <Building2 size={18} />
        Регион, реестры и правила комиссий{' '}
        <ArrowUpRight className="inline" size={15} />
      </button>
      <Connections />
    </section>
  );
}
function Connections() {
  const [checks, set] = useState<Record<string, boolean>>();
  const [status, note] = useState('');
  async function inspect() {
    note('Проверяем…');
    set(undefined);
    try {
      const r = await fetch('/api/admin/readiness', {
        headers: await authHeaders(),
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) throw Error();
      set(await r.json());
      note(
        'Проверено наличие настроек. Работу внешних сервисов нужно проверить отдельно.',
      );
    } catch {
      note(
        'Статус недоступен. Проверьте подключение к серверу и права доступа.',
      );
    }
  }
  async function sendTest() {
    note('Отправляем проверочное уведомление…');
    try {
      const r = await fetch('/api/admin/owner-alerts/test', {
        method: 'POST',
        headers: await authHeaders(),
        signal: AbortSignal.timeout(20000),
      });
      if (r.status === 403) return note('Проверочное уведомление может отправить только владелец платформы.');
      if (!r.ok) throw Error();
      const sent: Record<string, boolean | null> = await r.json();
      const word = (v: boolean | null) => (v === null ? 'не настроен' : v ? 'отправлено' : 'ошибка');
      note(`Telegram: ${word(sent.telegram)} · Почта: ${word(sent.email)} · В приложении: ${word(sent.bell)}`);
    } catch {
      note('Не удалось отправить уведомление. Проверьте подключение к серверу.');
    }
  }
  return (
    <details className="border rounded-card p-3">
      <summary className="font-semibold cursor-pointer">
        Подключения и ключи
      </summary>
      <p className="my-3">
        Ключи меняются в хранилище секретов сервера. Их значения здесь скрыты.
      </p>
      <button type="button" className={button + ' flex gap-2 items-center'} onClick={inspect}>
        <ShieldCheck size={16} /> Проверить настройки
      </button>
      <button type="button" className="ml-3 min-h-11 underline" onClick={sendTest}>
        Отправить проверочное уведомление
      </button>
      <p role="status">{status}</p>
      {Object.entries(checks ?? {}).map(([k, v]) => (
        <div key={k} className="flex flex-wrap justify-between py-1">
          <span>{k}</span>
          <strong>{v ? 'Настроено' : 'Проверить'}</strong>
        </div>
      ))}
    </details>
  );
}
