import { useLanguage } from '../i18n';
import {CrmOverview,type CrmEntry} from './CrmOverview';
import LaunchStatus from './LaunchStatus';
import {addDaysToIso} from '../utils/pricingCalendar';
import DailyInbox, { type QuickReply } from './DailyInbox';
import React, { useState, useEffect } from 'react';
import {
  doc,
  onSnapshot,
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
  PartnerAccount,
} from '../types';
import { authHeaders } from '../services/ledgerClient';
import {
  ArrowUpRight,
  Building2,
  CalendarDays,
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
  | 'access'
  | 'customers'
  | 'developers';
type Mode = 'unknown' | 'owned' | 'managed' | 'partner';
type Mark = { mode: Mode; updatedAt: { toMillis(): number } };
/** Who runs the listing. Internal bookkeeping only: rights, commissions and payouts do not depend on it. */
export function WorkMode({source, id: assetId, title, destination, uid}: {source: string; id: string; title: string; destination: string; uid: string; key?: string}) {
  const {t} = useLanguage();
  const id = source + '_' + assetId;
  const [mark, set] = useState<Mark>();
  const [ready, load] = useState(false), [note, tell] = useState(''), [busy, lock] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'portfolioAssignments', id), {includeMetadataChanges: true}, s => {
    const ok = !s.metadata.fromCache && !s.metadata.hasPendingWrites;
    load(ok);
    if (ok) set(s.data() as Mark | undefined);
  }, () => { load(false); tell(t('Не удалось загрузить. Проверьте права доступа.', 'Could not load. Check your access.')); }), [id]);
  const modes: Record<Mode, string> = {
    unknown: t('Не указан', 'Not set'), owned: t('Собственный объект', 'Own property'),
    managed: t('В управлении', 'Managed by us'), partner: t('Предложение партнёра', 'Partner offer'),
  };
  async function change(mode: Mode) {
    if (!ready || busy) return;
    lock(true); tell('');
    try {
      const ref = doc(db, 'portfolioAssignments', id);
      await runTransaction(db, async tx => {
        const row = await tx.get(ref);
        if (row.data()?.updatedAt.toMillis() !== mark?.updatedAt.toMillis()) throw Error('stale');
        tx.set(ref, {mode, source, assetId, destinationId: destination, updatedBy: uid, updatedAt: serverTimestamp()});
      });
      tell(t('Изменения сохранены.', 'Changes saved.'));
    } catch {
      tell(t('Не удалось сохранить. Проверьте последнюю версию и повторите попытку.', 'Not saved. Check the latest version and try again.'));
    } finally { lock(false); }
  }
  return <label className="block text-sm"><span className="font-semibold">{t('Кто ведёт объект', 'Who runs it')}</span>
    <select disabled={!ready || busy} aria-label={t('Тип работы', 'Working mode') + ' · ' + title} value={mark?.mode ?? 'unknown'} onChange={e => void change(e.target.value as Mode)}
      className="mt-1 min-h-11 w-full rounded-ctl border border-line bg-white px-3 text-base disabled:opacity-60">
      {(Object.keys(modes) as Mode[]).map(k => <option key={k} value={k}>{modes[k]}</option>)}
    </select>
    {note && <span role="status" className="mt-1 block text-muted">{note}</span>}
  </label>;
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
        ? [{ b, event: t('Заезд','Arrival') }]
        : hostEvent(b, day, 'departure') && !b.departedAt
          ? [{ b, event: t('Выезд','Departure') }]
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
      {!ready && (
        <p role="status" className="bg-ochre-50 p-3 rounded-card">
          {t('Данные ещё не подтверждены сервером. Итоги временно скрыты.','Waiting for server confirmation. Totals are temporarily hidden.')}
        </p>
      )}
      {ready && <section className="rounded-card border border-line p-4">
        <h3 className="text-card">{t('Требуют внимания','Needs attention')}</h3>
        {jobs.some(([, count]) => count > 0) ? <ul className="mt-2 grid gap-x-5 sm:grid-cols-2">
          {jobs.filter(([, count]) => count > 0).map(([caption, count, target]) => <li key={caption}>
            <button type="button" className="flex min-h-11 w-full cursor-pointer items-center gap-3 border-t border-line-soft py-2 text-left text-base hover:underline" onClick={() => go(target)}>
              <span className={'min-w-8 rounded-ctl p-1 text-center font-semibold tabular-nums ' + (target === 'dispatch' ? 'bg-danger-50 text-danger' : 'bg-mist')}>{count}</span>
              {caption}
              <ArrowUpRight size={16} className="ml-auto shrink-0" aria-hidden/>
            </button></li>)}
        </ul> : <p className="mt-1 text-muted">{t('Проверять сейчас нечего.','Nothing to review now.')}</p>}
      </section>}
      {ready && <CrmOverview destination={destination} today={today} rows={enquiries} open={enterCrm}/> }
      {ready && <DailyInbox key={JSON.stringify([destination, uid])} destination={destination} rows={enquiries} reply={reply} open={()=>go('admin')}/>}
      <div className="flex gap-3 flex-wrap items-center justify-between">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <CalendarDays size={20} />
          {t('Заезды и выезды','Arrivals and departures')}
        </h3>
        <input
          type="date"
          aria-label={t('Дата заездов и выездов','Date of arrivals and departures')}
          className={button}
          value={day}
          onChange={(e) => date(e.target.value || today)}
        />
        <div className="flex gap-2">
          {[t('Сегодня','Today'), t('Завтра','Tomorrow')].map((label, i) => (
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
          <p className="text-muted">{t('На эту дату никто не заезжает и не выезжает.','No arrivals or departures on this date.')}</p>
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
      {ready && (paid.length > 0 || invalid > 0) && <div className="rounded-card border p-4 space-y-3">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <Wallet size={20} />
          {t('Оплаченные счета','Paid invoices')}
        </h3>
        <div className="flex flex-wrap gap-2">
          <input
            type="month"
            aria-label={t('Месяц оплаты','Payment month')}
            className={button + ' max-w-full'}
            value={month}
            onChange={(e) => period(e.target.value)}
          />
          <button type="button" className="underline" onClick={() => period('')}>
            {t('Всё время','All time')}
          </button>
        </div>
        {(
          <>
            <dl>
              {(
                [
                  [t('Оплачено за вычетом возвратов','Paid, less refunds'), totals.paid],
                  [t('Комиссия платформы','Platform commission'), totals.commission],
                  [t('Начислено партнёрам','Owed to partners'), totals.payable],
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
              {t('Только счета со статусом «Оплачен». Офлайн-поступления и фактические выплаты сверяйте в финансах.','Only invoices marked paid. Check offline receipts and actual payouts in finance.')}
            </p>
            {(invalid > 0 || missing > 0) && (
              <p className="bg-ochre-50 p-2">
                {t('Исключено некорректных счетов','Invalid invoices left out')}: {invalid}. {t('Без даты оплаты, считаются только за всё время','No payment date, counted only for all time')}: {missing}.
              </p>
            )}
            <details>
              <summary className="cursor-pointer">
                {t('Счета в расчёте','Invoices counted')} · {selected.length}
              </summary>
              <ul className="max-h-52 overflow-auto">
                {selected.map((i) => (
                  <li className="border-b py-2 break-words" key={i.id}>
                    {i.id} · {i.paidAtText || t('Без даты','No date')} ·{' '}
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
          {t('Открыть финансы','Open finance')}
        </button>
      </div>}
      <button type="button"
        className={button + ' flex gap-2 items-center w-full'}
        onClick={settings}
      >
        <Building2 size={18} />
        {t('Регион, реестры и правила комиссий','Region, registers and commission rules')}{' '}
        <ArrowUpRight className="inline" size={15} />
      </button>
      {owner && <LaunchStatus/>}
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
