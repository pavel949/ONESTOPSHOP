import { useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { BedDouble, Car, FileCheck2, MessageCircle, Plane, PlaneLanding, ShieldCheck, Sparkles, Ticket, UtensilsCrossed, X } from 'lucide-react';
import type { BookingRecord, CustomerEnquiry, EnquiryType, Invoice, RelocationTask, ServiceTicket } from '../types';
import type { DirectOrder } from '../domain/direct';
import { destinationDay } from '../domain/destinationClock';
import { guestSubject } from '../domain/guestThread';
import { lifeHref } from '../domain/lifeRoute';
import { tripDateLabel } from '../domain/tripContinuity';
import {
  accountTrip, arrangedSteps, emptyTrip, inTrip, mergeTrip, nextStep, planProgress, planSteps, readLocalTrip, requestCategory,
  stepReady, tripDates, tripRecords, writeLocalTrip,
  type LocalTrip, type OwnItem, type StepLookup, type StepState, type Trip, type TripMark, type TripRecord, type TripStepId,
} from '../domain/tripPlan';
import { useLanguage } from '../i18n';
import { directRows } from '../services/directClient';
import { useTripBundle } from '../tripBundle';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { GuestRequests, guestCancelled } from './GuestRequest';
import { BookingDate } from './RequestFields';

type Request = {
  onCreated?: (id: string) => void; enquiryType: EnquiryType; subjectTitle: string; message: string; situationCategory: string;
  checkInDate?: string; checkOutDate?: string; guests?: number; relatedBookingId?: string;
};
export type TripChoice = { step: TripStepId; from: string; to: string; guests: number; stay: string };
type Props = {
  uid: string | null; destinationId: string; destination: string; lookup: StepLookup;
  bookings: BookingRecord[]; tickets: ServiceTicket[]; enquiries: CustomerEnquiry[]; invoices: Invoice[]; tasks: RelocationTask[];
  /** Saved offers a guest may add to the request. */
  offers: { id: string; kind: string; title?: string }[];
  login: () => void;
  choose: (choice: TripChoice) => void;
  send: (request: Request) => Promise<void>;
  saveTrip: (trip: Trip) => Promise<void>;
  addOwn: (titles: string[]) => Promise<void>;
  toggleOwn: (id: string) => Promise<void>;
  removeOwn: (id: string) => Promise<void>;
};

const icons = { stay: BedDouble, flight: Plane, docs: FileCheck2, insurance: ShieldCheck, fast: Ticket, transfer: PlaneLanding, car: Car, leisure: Sparkles, table: UtensilsCrossed };
const text = 'inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4';

/** «План поездки»: one route from the villa to the restaurant. Each step shows what the guest has really booked or asked for. */
export default function TripPlan({ uid, destinationId, destination, lookup, bookings, tickets, enquiries, invoices, tasks, offers, login, choose, send, ...store }: Props) {
  const { t, locale } = useLanguage();
  const today = destinationDay(destinationId);
  const { items: cart, setDrawerOpen } = useTripBundle();
  const guestRequests = useContext(GuestRequests);
  const canSend = !!uid || guestRequests;

  // --- What the guest told us. An account keeps it for every device, otherwise it stays on this one.
  const account = useMemo(() => uid ? accountTrip(tasks, destinationId, today) : null, [uid, tasks, destinationId, today]);
  const [local, setLocal] = useState<LocalTrip>(() => readLocalTrip(destinationId, today) ?? { ...emptyTrip(), own: [] });
  const [draft, setDraft] = useState<Trip | null>(null);
  const trip: Trip = draft ?? account?.trip ?? local;
  const own: OwnItem[] = account ? account.own : local.own;
  const [failed, fail] = useState(false);
  const [busy, lock] = useState('');
  const queue = useRef(Promise.resolve());
  const latest = useRef(0);

  function change(next: Trip) {
    if (!uid) {
      const row = { ...next, own: local.own };
      setLocal(row);
      return writeLocalTrip(destinationId, row);
    }
    setDraft(next);
    fail(false);
    const turn = ++latest.current;
    // Quick ticks are saved in order. The answer on screen stays until the last one is stored.
    queue.current = queue.current.then(() => store.saveTrip(next)).then(
      () => { if (turn === latest.current) setDraft(null); },
      () => { if (turn === latest.current) { setDraft(null); fail(true); } });
  }
  const joined = useRef('');
  useEffect(() => {
    if (!uid || !account || joined.current === uid) return;
    joined.current = uid;
    const before = readLocalTrip(destinationId, today);
    if (!before) return;
    const { own: items, ...rest } = before;
    const missing = items.filter((x) => !x.done && !account.own.some((o) => o.title === x.title)).map((x) => x.title);
    void (async () => {
      try {
        await store.saveTrip(mergeTrip(account.trip, rest));
        if (missing.length) await store.addOwn(missing);
        writeLocalTrip(destinationId, null);
        setLocal({ ...emptyTrip(), own: [] });
      } catch { joined.current = ''; fail(true); }
    })();
  }, [uid, account]);
  const mark = (id: TripStepId, value?: TripMark) => {
    const marks = { ...trip.marks };
    if (value) marks[id] = value; else delete marks[id];
    change({ ...trip, marks });
  };
  const act = async (key: string, work: () => Promise<void>) => {
    if (busy) return;
    lock(key); fail(false);
    try { await work(); } catch { fail(true); } finally { lock(''); }
  };
  const editOwn = (next: OwnItem[]) => {
    const row = { ...local, own: next };
    setLocal(row);
    writeLocalTrip(destinationId, row);
  };

  // --- What has really been booked or asked for.
  const [direct, setDirect] = useState<DirectOrder[]>([]);
  useEffect(() => {
    setDirect([]);
    if (!uid) return;
    let live = true;
    directRows('buyer').then((rows) => { if (live && Array.isArray(rows)) setDirect(rows); }, () => undefined);
    return () => { live = false; };
  }, [uid]);
  const records = tripRecords({ uid: uid ?? '', destination: destinationId, today, lookup, bookings, tickets, enquiries, invoices, direct, cart });
  const dates = tripDates(trip, records);
  const current = records.filter((x) => inTrip(x, dates));
  const others = records.filter((x) => !current.includes(x) || !x.steps.length);
  const steps = planSteps(trip, current);
  const { done, total } = planProgress(steps, own);
  const next = nextStep(steps);
  const stay = current.find((x) => x.kind === 'booking' && x.steps[0] === 'stay');

  const names: Record<TripStepId, string> = {
    stay: t('Жильё', 'Place to stay'), flight: t('Билеты на самолёт', 'Flight tickets'), docs: t('Виза и документы для въезда', 'Visa and entry documents'),
    insurance: t('Страховка', 'Travel insurance'), fast: 'Fast Track', transfer: t('Трансфер из аэропорта', 'Airport transfer'),
    car: t('Автомобиль или байк', 'Car or motorbike'), leisure: t('Впечатления', 'Experiences'), table: t('Рестораны и гастрономия', 'Restaurants & dining'),
  };
  const hints: Record<TripStepId, string> = {
    stay: t('Вилла, апартаменты или отель на Ваши даты.', 'A villa, an apartment or a hotel for your dates.'),
    flight: t('Номер рейса понадобится для трансфера и встречи.', 'We need the flight number for the transfer and the welcome.'),
    docs: t('Проверьте срок паспорта и правила въезда.', 'Check your passport expiry date and the entry rules.'),
    insurance: t('Проверьте, что полис покрывает вождение и лечение.', 'Check that the policy covers driving and medical care.'),
    fast: t('Встреча в аэропорту и сопровождение.', 'Welcome and escort at the airport.'),
    transfer: t('Водитель встретит и довезёт до жилья.', 'A driver meets you and takes you to your stay.'),
    car: t('Прокат на весь срок или на несколько дней.', 'Rental for the whole stay or a few days.'),
    leisure: t('Морские прогулки, экскурсии и яхты.', 'Sea trips, tours and yachts.'),
    table: t('Забронируем столик заранее.', 'We book a table in advance.'),
  };
  const labels: Partial<Record<StepState, string>> = {
    cart: t('В корзине', 'In the basket'), sent: t('Заявка отправлена', 'Request sent'), asked: t('Заявка отправлена', 'Request sent'),
    answered: t('Есть ответ', 'We replied'), wait: t('Ждёт подтверждения', 'Awaiting confirmation'), pay: t('Ждёт оплаты', 'Awaiting payment'),
    confirmed: t('Подтверждено', 'Confirmed'), done: t('Готово', 'Done'),
  };
  const groups: { title: string; ids: TripStepId[] }[] = [
    { title: t('До поездки', 'Before you travel'), ids: ['stay', 'flight', 'docs', 'insurance'] },
    { title: t('День прилёта', 'Arrival day'), ids: ['fast', 'transfer', 'car'] },
    { title: t('Во время поездки', 'During your stay'), ids: ['leisure', 'table'] },
  ];
  const chooseLabel: Partial<Record<TripStepId, string>> = {
    stay: t('Выбрать жильё', 'Choose a place'), docs: t('Правила въезда', 'Entry rules'), fast: t('Выбрать Fast Track', 'Choose Fast Track'), transfer: t('Рассчитать трансфер', 'Get a transfer price'),
    car: t('Выбрать машину', 'Choose a vehicle'), leisure: t('Выбрать', 'Browse'), table: t('Выбрать ресторан', 'Choose a restaurant'),
  };
  const hub = (params: Record<string, string>) => '/?' + new URLSearchParams({ tab: 'crm-profile', dest: destinationId, lang: locale, ...params });
  const openHref = (x: TripRecord) => x.kind === 'enquiry' ? hub({ section: 'enquiries', thread: x.id }) : hub({ section: 'trips', order: x.kind + '-' + x.id });
  const openLabel = (x: TripRecord) => x.kind === 'enquiry'
    ? x.state === 'answered' ? t('Прочитать ответ', 'Read the reply') : t('Открыть переписку', 'Open conversation')
    : x.state === 'pay' ? t('Перейти к оплате', 'Go to payment') : t('Детали заказа', 'Order details');
  const badge = (state: StepState) => labels[state] && <span className={'shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ' + (
    stepReady(state) ? 'bg-confirmed-50 text-confirmed' : state === 'answered' || state === 'pay' ? 'bg-ochre-50 text-ink' : 'bg-mist text-ink')}>{labels[state]}</span>;
  const main = 'inline-flex min-h-11 items-center rounded-ctl bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-hover';
  const record = (x: TripRecord, plain = false, first = false) => <li key={x.kind + x.id} data-trip-record={x.kind} className="min-w-0 text-sm">
    <p className="break-words text-ink">{!plain && x.kind === 'enquiry' && x.steps.length > 1 ? t('Одна заявка на несколько услуг', 'One request for several services') : guestSubject(x.title, t)}</p>
    <p className="flex flex-wrap items-center gap-x-3 text-muted">
      {x.day && <time dateTime={x.day}>{tripDateLabel(x.day, locale)}</time>}
      {plain && badge(x.state)}
      {x.kind === 'cart' ? <button type="button" className={text} onClick={() => setDrawerOpen(true)}>{t('Открыть корзину', 'Open basket')}</button>
        : <a className={first && (x.state === 'answered' || x.state === 'pay') ? main : text} href={openHref(x)}>{openLabel(x)}</a>}
    </p>
  </li>;

  // --- One request to the concierge for everything ticked.
  const [asked, ask] = useState<TripStepId[]>([]);
  const [liked, like] = useState<string[]>([]);
  const [note, write] = useState('');
  const [sending, setSending] = useState<'' | 'busy' | 'error'>('');
  const [receipt, setReceipt] = useState<{ thread: string } | null>(null);
  const desk = useRef<HTMLElement>(null);
  const comment = useRef<HTMLTextAreaElement>(null);
  const saved = offers.filter((x) => x.title).slice(0, 12);
  const openSteps = arrangedSteps.filter((id) => ['open', 'cart'].includes(steps.find((x) => x.id === id)!.state));
  const chosen = asked.filter((id) => openSteps.includes(id));
  const picks = saved.filter((x) => liked.includes(x.kind + ':' + x.id)).map((x) => x.title!.slice(0, 120));
  const wish = [
    [tripDateLabel(dates.from, locale), tripDateLabel(dates.to, locale)].filter(Boolean).join(' — '),
    t('Гостей', 'Guests') + ' · ' + dates.guests,
    chosen.map((id) => names[id]).join(', '), picks.join('\n'), note.trim(),
  ].filter(Boolean).join('\n').slice(0, 1800);
  const nothing = !chosen.length && !picks.length && note.trim().length < 2;
  const toConcierge = (id: TripStepId) => {
    setReceipt(null);
    ask((prev) => prev.includes(id) ? prev : [...prev, id]);
    desk.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    comment.current?.focus({ preventScroll: true });
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSend) return login();
    if (nothing || sending === 'busy') return;
    setSending('busy');
    let thread = '';
    try {
      await send({
        onCreated: (id) => { thread = id; },
        enquiryType: chosen.length === 1 && chosen[0] === 'stay' ? 'booking_inquiry' : 'service_enquiry',
        subjectTitle: (t('План поездки', 'Trip plan') + ' · ' + (chosen.map((id) => names[id]).join(', ') || destination)).slice(0, 180),
        situationCategory: requestCategory(chosen), message: wish, guests: dates.guests,
        ...(dates.from ? { checkInDate: dates.from } : {}), ...(dates.to ? { checkOutDate: dates.to } : {}),
        ...(stay && uid ? { relatedBookingId: stay.id } : {}),
      });
      if (!uid && chosen.length) change({ ...trip, marks: { ...trip.marks, ...Object.fromEntries(chosen.map((id) => [id, 'asked' as const])) } });
      ask([]); like([]); write(''); setSending(''); setReceipt({ thread });
    } catch (error) { setSending(guestCancelled(error) ? '' : 'error'); }
  }

  const [title, setTitle] = useState('');
  const addItem = (e: FormEvent) => {
    e.preventDefault();
    const value = title.trim();
    if (!value) return;
    if (!uid) { editOwn([...local.own, { id: crypto.randomUUID(), title: value.slice(0, 200), done: false }]); return setTitle(''); }
    void act('add', async () => { await store.addOwn([value]); setTitle(''); });
  };
  const skipped = steps.filter((x) => x.state === 'skip');
  const field = 'mt-1 block w-full min-h-11 rounded-ctl border border-line bg-white px-3 text-base';
  const box = 'mt-0.5 size-5 shrink-0 accent-ocean disabled:opacity-100';
  const card = 'min-w-0 rounded-card border border-line bg-white p-4 sm:p-5';

  const row = (id: TripStepId): ReactNode => {
    const { state, records: rows } = steps.find((x) => x.id === id)!;
    if (state === 'skip') return null;
    const Icon = icons[id], ready = stepReady(state), first = id === next, fresh = state === 'open' || state === 'cart';
    const arranged = arrangedSteps.includes(id);
    return <li key={id} data-trip-step={id} data-state={state} className="flex min-w-0 gap-3 py-4 last:pb-0">
      <input type="checkbox" id={'trip-' + id} className={box} checked={ready} disabled={state === 'confirmed'}
        aria-label={names[id] + ' · ' + t('готово', 'done')} onChange={() => mark(id, trip.marks[id] === 'done' ? undefined : 'done')}/>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <label htmlFor={'trip-' + id} className={'inline-flex items-center gap-2 font-semibold ' + (state === 'done' ? 'text-muted' : 'text-ink')}>
            <Icon size={18} className="shrink-0 text-ocean" aria-hidden/>{names[id]}
          </label>
          {badge(state)}
        </div>
        {!rows.length && !ready && state !== 'asked' && <p className="text-sm text-muted">{hints[id]}</p>}
        {state === 'asked' && !rows.length && <p className="text-sm text-muted">{t('Ответим по контакту, который Вы оставили.', 'We will reply to the contact you gave.')}</p>}
        {rows.length > 0 && <ul className="space-y-1">{rows.map((x) => record(x, rows.length > 1, first))}</ul>}
        {fresh && <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
          {chooseLabel[id] && state === 'open' && !(id === 'docs' && destinationId === 'bali') && <button type="button"
            className={'inline-flex min-h-11 items-center rounded-ctl px-4 text-sm font-semibold ' + (first ? 'bg-brand text-white hover:bg-brand-hover' : 'border border-brand bg-white text-brand hover:bg-mist')}
            onClick={() => choose({ step: id, ...dates, stay: stay?.id ?? '' })}>{chooseLabel[id]}</button>}
          {arranged && <button type="button" className={text} onClick={() => toConcierge(id)}>{t('Поручить консьержу', 'Ask the concierge')}</button>}
          {state === 'open' && <button type="button" className="inline-flex min-h-11 items-center text-sm text-muted underline underline-offset-4" onClick={() => mark(id, 'skip')}>{t('Не нужно', 'Not needed')}</button>}
        </div>}
      </div>
    </li>;
  };

  return <section data-trip-plan="" className="space-y-5 text-ink" aria-label={t('План поездки', 'Trip plan')}>
    <header className="space-y-1">
      <p className="text-sm font-semibold text-ocean">{destination}</p>
      <h1 className="text-page text-ink">{t('План поездки', 'Trip plan')}</h1>
      <button type="button" className={text + ' gap-2 lg:hidden'} onClick={() => desk.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
        <MessageCircle size={17} aria-hidden/>{t('Связаться с консьержем', 'Contact the concierge')}</button>
    </header>
    <div className={card + ' space-y-4'}>
      <div className="grid grid-cols-2 gap-3 text-sm font-semibold sm:grid-cols-[1fr_1fr_8rem]">
        <label className="min-w-0">{t('Прилёт', 'Arrival')}
          <span className="mt-1 flex font-normal [&_span]:w-full"><BookingDate min={today} value={dates.from} onChange={(e) => change({ ...trip, guests: dates.guests, from: e.target.value, to: e.target.value && dates.to > e.target.value ? dates.to : '' })}/></span></label>
        <label className="min-w-0">{t('Вылет', 'Departure')}
          <span className="mt-1 flex font-normal [&_span]:w-full"><BookingDate min={dates.from || today} value={dates.to} disabled={!dates.from} onChange={(e) => change({ ...trip, guests: dates.guests, from: dates.from, to: e.target.value > dates.from ? e.target.value : '' })}/></span></label>
        <label className="col-span-2 min-w-0 sm:col-span-1">{t('Гостей', 'Guests')}
          <select className={field + ' font-normal'} value={dates.guests} onChange={(e) => change({ ...trip, from: dates.from, to: dates.to, guests: Number(e.target.value) })}>
            {Array.from({ length: 30 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select></label>
      </div>
      <div className="space-y-2" data-trip-progress={`${done}/${total}`}>
        <p className="text-sm font-semibold tabular-nums">{t('Готово', 'Done')}: {done} / {total}</p>
        <div className="h-1.5 overflow-hidden rounded-full bg-mist" aria-hidden><div className="h-full rounded-full bg-ocean" style={{ width: `${total ? done / total * 100 : 0}%` }}/></div>
      </div>
      {!uid && <p className="text-sm text-muted">{t('План хранится на этом устройстве.', 'Your plan is kept on this device.')}{' '}
        <button type="button" className={text} onClick={login}>{t('Войти, чтобы видеть брони и ответы', 'Sign in to see bookings and replies')}</button></p>}
      {failed && <p role="alert" className="text-sm text-danger">{t('Не удалось сохранить. Попробуйте ещё раз.', 'Could not save. Try again.')}</p>}
    </div>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-5">
        {groups.map((g) => g.ids.some((id) => !skipped.some((x) => x.id === id)) && <section key={g.title} className={card}>
          <h2 className="text-card">{g.title}</h2>
          <ul className="divide-y divide-line">{g.ids.map(row)}</ul>
        </section>)}
        <section className={card} data-trip-own="">
          <h2 className="text-card">{t('Свои дела', 'Your own list')}</h2>
          {own.length > 0 && <ul className="divide-y divide-line">{own.map((x) => <li key={x.id} className="flex items-center gap-2">
            <label className="flex min-h-12 min-w-0 flex-1 cursor-pointer items-start gap-3 py-3">
              <input type="checkbox" className={box} checked={x.done} disabled={busy === x.id}
                onChange={() => uid ? void act(x.id, () => store.toggleOwn(x.id)) : editOwn(local.own.map((o) => o.id === x.id ? { ...o, done: !o.done } : o))}/>
              <span className={'min-w-0 break-words ' + (x.done ? 'text-muted line-through' : '')}>{x.title}</span>
            </label>
            <button type="button" className="grid size-11 shrink-0 place-items-center text-muted hover:text-danger" aria-label={t('Убрать', 'Remove') + ' · ' + x.title}
              onClick={() => uid ? void act(x.id, () => store.removeOwn(x.id)) : editOwn(local.own.filter((o) => o.id !== x.id))}><X size={16} aria-hidden/></button>
          </li>)}</ul>}
          <form className="flex items-end gap-2 pt-2" onSubmit={addItem}>
            <label className="min-w-0 grow text-sm">{t('Что ещё не забыть', 'What else to remember')}
              <input className={field} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Например, взять права', 'For example, bring the driving licence')}/></label>
            <button type="submit" disabled={busy === 'add' || !title.trim()} className="min-h-11 shrink-0 rounded-ctl border border-brand bg-white px-4 text-sm font-semibold text-brand disabled:opacity-50">{t('Добавить', 'Add')}</button>
          </form>
        </section>
        {others.length > 0 && <section className={card} data-trip-others="">
          <h2 className="text-card">{t('Другие заявки и заказы', 'Other requests and orders')}</h2>
          <ul className="space-y-3 pt-3">{others.map((x) => record(x, true))}</ul>
        </section>}
        {skipped.length > 0 && <details className={card} data-trip-skipped="">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">{t('Не нужно', 'Not needed')} · {skipped.length}</summary>
          <ul>{skipped.map((x) => <li key={x.id} className="flex items-center justify-between gap-3 text-sm"><span>{names[x.id]}</span>
            <button type="button" className={text} onClick={() => mark(x.id)}>{t('Вернуть в план', 'Put back')}</button></li>)}</ul>
        </details>}
        <a className={text} href={lifeHref(destinationId, locale)}>{t('Советы для жизни на острове', 'Advice for island life')}</a>
      </div>
      <aside ref={desk} data-trip-concierge="" aria-label={t('Консьерж', 'Concierge')} className={card + ' scroll-mt-24 space-y-3 lg:sticky lg:top-24'}>
        <h2 className="text-card">{t('Поручить консьержу', 'Ask the concierge')}</h2>
        {receipt ? <div role="status" className="space-y-2 text-sm">
          <p className="font-semibold">{t('Заявка отправлена', 'Request sent')}</p>
          <p className="text-muted">{uid ? t('Ответ появится в этом плане и в сообщениях кабинета.', 'You will see our reply in this plan and in your account messages.') : t('Ответим по контакту, который Вы оставили.', 'We will reply to the contact you gave.')}</p>
          {receipt.thread && <a className={text} href={hub({ section: 'enquiries', thread: receipt.thread })}>{t('Открыть переписку', 'Open conversation')}</a>}
          <button type="button" className={text + ' block'} onClick={() => setReceipt(null)}>{t('Отправить ещё одну', 'Send another one')}</button>
        </div> : <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          <p className="text-sm text-muted">{t('Отметьте, что подобрать. Проверим наличие и назовём цену.', 'Tick what you need. We will check availability and tell you the price.')}</p>
          {openSteps.length > 0 && <fieldset><legend className="sr-only">{t('Что подобрать', 'What to arrange')}</legend>
            {openSteps.map((id) => <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-ocean" checked={chosen.includes(id)} onChange={() => ask((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])}/>{names[id]}</label>)}
          </fieldset>}
          {saved.length > 0 && <fieldset className="border-t border-line pt-3"><legend className="float-left w-full text-sm font-semibold">{t('Из избранного', 'From saved offers')}</legend>
            {saved.map((x) => { const key = x.kind + ':' + x.id; return <label key={key} className="flex min-h-11 w-full cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-ocean" checked={liked.includes(key)} onChange={() => like((prev) => prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key])}/>
              <span className="min-w-0 break-words">{x.title}</span></label>; })}
          </fieldset>}
          <label className="block text-sm font-semibold">{t('Комментарий', 'Comment')}
            <textarea ref={comment} rows={3} maxLength={800} value={note} onChange={(e) => write(e.target.value)} className="mt-1 block w-full rounded-ctl border border-line bg-white p-3 text-base font-normal"
              placeholder={t('Рейс, детское кресло, пожелания', 'Flight, child seat, preferences')}/></label>
          {sending === 'error' && <p role="alert" className="text-sm text-danger">{t('Не удалось отправить. Проверьте сообщения в кабинете, затем повторите.', 'Could not send. Check your account messages, then try again.')}</p>}
          <button type="submit" disabled={sending === 'busy' || (canSend && nothing)} className="min-h-12 w-full rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover disabled:opacity-50">
            {sending === 'busy' ? t('Отправляем…', 'Sending…') : canSend ? t('Отправить заявку', 'Send request') : t('Войти, чтобы отправить', 'Sign in to send')}</button>
        </form>}
        <a className="flex min-h-11 items-center justify-center gap-2 rounded-ctl border border-line text-sm font-semibold text-brand hover:bg-mist" target="_blank" rel="noopener noreferrer"
          href={buildAdminWhatsAppUrl([t('План поездки', 'Trip plan') + ' · ' + destination, wish].join('\n'))}><MessageCircle size={17} aria-hidden/>{t('Написать в WhatsApp', 'Message on WhatsApp')}</a>
      </aside>
    </div>
  </section>;
}
