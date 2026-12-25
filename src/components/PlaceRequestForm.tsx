import {useContext, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode} from 'react'
import {X} from 'lucide-react'
import {useLanguage} from '../i18n'
import {attribution} from '../domain/attribution'
import {openRules, seatings, wording, type BookingRules, type HotelPlace, type Seating, type Treatment} from '../domain/hotelCard'
import {addDays, askProblem, dayText, eventNeeds, eventTypes, localNow, requestLimits, suggestHall, timeOptions, type Ask, type AskProblem, type EventNeed, type EventType, type RequestKind} from '../domain/placeRequest'
import {thb} from '../domain/thb'
import {authHeaders} from '../services/ledgerClient'
import {responsive} from '../utils/responsiveImage'
import {GuestContactFields, useGuestContact} from './GuestContact'
import {GuideContact} from './GuideContact'
import {button, Chips, control, Stepper} from './kit'

export type Venue = {
  /** `hotel:<hotel>:<place>`, `catalog:<offer>` or `guide:<card>` */
  id: string; kind: RequestKind; destinationId: string; name: string; hotel?: string; photo?: string; note?: string
  rules?: BookingRules; treatments?: Treatment[]; halls?: HotelPlace[]
}
export type When = {date: string; time: string; guests: number}

export function useAskReason(): (code: AskProblem | string, max?: number, notice?: number) => string {
  const {t} = useLanguage()
  return (code, max = 0, notice = 0) => ({
    date: t('Выберите день.', 'Choose a day.'), past: t('Это время уже прошло. Выберите другое.', 'This time has passed. Choose another one.'), time: t('Выберите время.', 'Choose a time.'),
    notice: t('На это время уже поздно отправлять запрос. Запросы принимаем не позже чем за', 'It is too late to ask for this time. Requests are accepted at least') + ' ' + notice + ' ' + t('ч.', 'h ahead.'),
    hours: t('В это время закрыто. Выберите другое.', 'Closed at this time. Choose another one.'), guests: t('Укажите число гостей.', 'Enter the number of guests.'),
    max: t('Самое большое число гостей здесь:', 'The largest group here:') + ' ' + max + '. ' + t('Для большей компании напишите нам в WhatsApp.', 'For a larger group, message us on WhatsApp.'),
    until: t('Проверьте даты: конец не раньше начала, до 14 дней.', 'Check the dates: the end is not before the start, up to 14 days.'), treatment: t('Выберите процедуру.', 'Choose a treatment.'),
    event: t('Проверьте рассадку и число номеров.', 'Check the seating and the number of rooms.'), wishes: t('Сократите пожелания до 500 знаков.', 'Shorten your wishes to 500 characters.'),
    contact: t('Укажите имя и телефон с кодом страны.', 'Add your name and a phone number with the country code.'),
    limit: t('Слишком много заявок подряд. Напишите нам в WhatsApp.', 'Too many requests in a row. Please message us on WhatsApp.'),
    closed: t('Это место сейчас не принимает запросы. Обновите страницу.', 'This place is not taking requests now. Refresh the page.'),
    schedule: t('Здесь столы выбирают в расписании. Обновите страницу.', 'Tables here are booked in the schedule. Refresh the page.'),
  }[code] ?? t('Не удалось отправить. Проверьте связь и повторите.', 'Not sent. Check the connection and try again.'))
}

/** Day, time and number of guests. Used by the form, by «another time» on the guest's page and nowhere else. */
export function WhenFields({value, onChange, destinationId, rules = openRules, minutes = 0, name, fixed}: {
  value: When; onChange: (patch: Partial<When>) => void; destinationId: string; rules?: BookingRules; minutes?: number; name: string; /** Another time for a request that stands: the number of guests stays, its own time is not offered again. */ fixed?: {date: string; time: string}
}) {
  const {t, lang, locale} = useLanguage()
  const today = localNow(destinationId).day, near = [today, addDays(today, 1), addDays(today, 2)]
  const picker = useRef<HTMLInputElement>(null), chip = useRef<HTMLButtonElement>(null)
  const [all, showAll] = useState(false)
  const words = lang === 'ru' ? 'ru' : locale === 'th' ? 'th' : 'en'
  const far = value.date && !near.includes(value.date), hasHours = !!rules.from
  const times = timeOptions(rules, destinationId, value.date, minutes).filter(x => value.date !== fixed?.date || x !== fixed.time)
  // A long day would be a wall of buttons: show the hours guests ask for most, the rest are one tap away.
  const from = Math.max(0, Math.min(times.length - 6, minutes ? 0 : times.findIndex(x => x >= '18:00')))
  const short = times.length > 8 && !all ? times.slice(from, from + 6) : times
  const shown = value.time && times.includes(value.time) && !short.includes(value.time) ? [...short, value.time].sort() : short
  return <>
    <Chips name={name + '-day'} label={t('День', 'Day')} value={[value.date]} onChange={date => onChange({date, time: ''})}
      options={near.map((day, i) => [day, i ? dayText(day, words) : t('Сегодня', 'Today')] as const)}>
      <button ref={chip} type="button" aria-pressed={!!far} onClick={() => picker.current?.click()}
        className="inline-flex min-h-11 cursor-pointer items-center rounded-ctl border border-line bg-white px-3.5 text-base font-medium text-ink hover:border-brand aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-white">
        {far ? dayText(value.date, words) : t('Другой день', 'Another day')}</button>
      {/* The calendar works on a real date field; the button above stands for it. */}
      <input ref={picker} type="date" tabIndex={-1} className="sr-only" aria-label={t('Другой день', 'Another day')} min={today} max={addDays(today, requestLimits.aheadDays)} value={value.date}
        onFocus={() => chip.current?.focus()} onChange={e => e.target.value && onChange({date: e.target.value, time: ''})}/>
    </Chips>
    {!hasHours ? <label className="block text-base font-semibold text-ink">{t('Время', 'Time')}
        <input type="time" required className={control + ' font-normal'} value={value.time} onChange={e => onChange({time: e.target.value})}/></label>
      : !value.date ? null
      : times.length ? <Chips name={name + '-time'} label={t('Время', 'Time')} value={[value.time]} onChange={time => onChange({time})} options={shown.map(x => [x, x] as const)}>
        {shown.length < times.length && <button type="button" onClick={() => showAll(true)}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-ctl border border-line bg-white px-3.5 text-base font-medium text-ink hover:border-brand">{t('Другое', 'Other')}</button>}
      </Chips>
      : <p role="status" className="rounded-ctl bg-mist p-3 text-base">{t('На этот день запросы уже не принимаем. Выберите другой.', 'This day no longer takes requests. Choose another one.')}</p>}
    {!fixed && <Stepper label={t('Гостей', 'Guests')} value={value.guests} min={1} max={rules.max || requestLimits.guests} onChange={guests => onChange({guests})} less={t('Меньше', 'Fewer')} more={t('Больше', 'More')}/>}
  </>
}

const number = (raw: string) => raw === '' ? 0 : Number(raw)

export default function PlaceRequestForm({venue, start, close, before}: {venue: Venue; start?: Partial<When>; close: () => void; before?: ReactNode}) {
  const {t, lang, locale} = useLanguage()
  const id = useId(), dialog = useRef<HTMLDialogElement>(null), attempt = useRef({body: '', id: ''})
  const session = useContext(GuideContact), contact = useGuestContact(), reason = useAskReason()
  const {kind, destinationId} = venue, rules = venue.rules ?? openRules, today = localNow(destinationId).day
  const [when, setWhen] = useState<When>({date: start?.date && start.date >= today ? start.date : '', time: start?.time ?? '', guests: Math.max(1, Math.min(rules.max || requestLimits.guests, start?.guests ?? (kind === 'time' ? 1 : 2)))})
  const [until, setUntil] = useState(''), [wishes, setWishes] = useState(''), [treatment, pick] = useState(venue.treatments?.length === 1 ? venue.treatments[0].id : '')
  const halls = venue.halls ?? [], offered = seatings.filter(s => halls.some(h => h.seats[s.id]))
  const [event, setEvent] = useState<{type: EventType; seating: Seating; needs: EventNeed[]; rooms: number}>({type: 'conference', seating: (offered[0] ?? seatings[0]).id, needs: [], rooms: 0})
  const [people, setPeople] = useState(0)
  const [busy, lock] = useState(false), [problem, warn] = useState('')
  const member = !!session?.authenticated
  useLayoutEffect(() => { dialog.current?.showModal(); return () => dialog.current?.close() }, [])
  useEffect(() => { warn('') }, [when, until, wishes, treatment, event, people, contact.draft])

  const chosen = venue.treatments?.find(x => x.id === treatment)
  const ask: Ask = kind === 'event'
    ? {kind, date: when.date, time: '', until: until || when.date, guests: people, wishes, event}
    : {kind, date: when.date, time: when.time, until: '', guests: when.guests, wishes, ...(kind === 'time' && treatment ? {treatment} : {})}
  const hall = kind === 'event' && people > 0 ? suggestHall(halls, event.seating, people, venue.id.split(':')[2]) : undefined
  const measured = halls.some(h => h.seats[event.seating])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const wrong = askProblem(ask, {destinationId, rules, treatments: venue.treatments}) || (!member && !contact.value ? 'contact' : '')
    if (wrong) return warn(reason(wrong, rules.max, rules.notice))
    lock(true); warn('')
    try {
      const body = JSON.stringify({...attribution(), venue: venue.id, ask, lang, ...(member ? {} : {guest: contact.draft})})
      // The same details keep one id, so a retry after a lost answer cannot create a second request.
      if (attempt.current.body !== body) attempt.current = {body, id: crypto.randomUUID()}
      const response = await fetch('/api/places/requests', {method: 'POST', headers: {...(member ? await authHeaders() : {}), 'Content-Type': 'application/json'},
        body: JSON.stringify({...JSON.parse(body), requestId: attempt.current.id}), signal: AbortSignal.timeout(20000)})
      const answer = await response.json().catch(() => null)
      if (response.ok) return location.assign(answer.link + '?lang=' + locale)
      warn(reason(answer?.code ?? '', rules.max, rules.notice))
    } catch { warn(reason('')) }
    lock(false)
  }
  const label = 'block text-base font-semibold text-ink', plain = control + ' font-normal'
  const title = kind === 'event' ? t('Мероприятие в отеле', 'Event at the hotel') : venue.name
  const send = kind === 'table' ? t('Запросить стол', 'Request a table') : kind === 'time' ? t('Запросить время', 'Request a time') : t('Запросить расчёт', 'Request a quote')
  const note = kind === 'table' ? t('Стол подтвердит ресторан. Сейчас ничего не списываем, оплата на месте.', 'The restaurant confirms the table. Nothing is charged now, you pay there.')
    : kind === 'time' ? t('Время подтвердит спа. Оплата на месте.', 'The spa confirms the time. You pay there.') : t('Пришлём одно предложение с ценами. Платить сейчас не нужно.', 'We send one offer with prices. No payment is due now.')

  return <dialog ref={dialog} data-place-request={kind} aria-labelledby={id + '-title'} onCancel={e => { e.preventDefault(); if (!busy) close() }} onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation() }}
    onClick={e => { if (e.target === dialog.current && !busy) close() }}
    className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain bg-cream p-0 text-ink backdrop:bg-ink/55 sm:m-auto sm:h-auto sm:max-h-[92dvh] sm:w-full sm:max-w-lg sm:rounded-sheet">
    <form onSubmit={submit} noValidate>
      <div className="sticky top-0 z-10 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-cream pl-4 pr-2 sm:pl-6">
        <span className="min-w-0 truncate text-base text-body">{venue.hotel && kind !== 'event' ? venue.hotel : send}</span>
        <button type="button" className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-ctl hover:bg-mist" aria-label={t('Закрыть', 'Close')} disabled={busy} onClick={close}><X className="size-5" aria-hidden/></button>
      </div>
      {venue.photo && kind !== 'event' && <img {...responsive(venue.photo, '(min-width: 640px) 512px, 100vw')} alt="" className="aspect-[13/5] w-full object-cover"/>}
      <div className="space-y-5 p-4 sm:p-6">
        <div><h2 id={id + '-title'} className="text-section">{title}</h2>
          {(kind === 'event' ? venue.hotel : venue.note) && <p className="mt-1 text-base text-muted">{kind === 'event' ? venue.hotel : venue.note}</p>}</div>
        {before}
        {kind === 'event' ? <>
          <Chips name={id + '-type'} hidden label={t('Что планируете', 'What are you planning')} value={[event.type]} onChange={type => setEvent({...event, type})} options={eventTypes.map(x => [x.id, t(x.ru, x.en)] as const)}/>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>{t('Начало', 'Start')}<input type="date" required className={plain} min={today} value={when.date} onChange={e => { setWhen({...when, date: e.target.value}); if (until && until < e.target.value) setUntil(e.target.value) }}/></label>
            <label className={label}>{t('Конец', 'End')}<input type="date" className={plain} min={when.date || today} max={when.date ? addDays(when.date, requestLimits.eventDays - 1) : undefined} value={until || when.date} onChange={e => setUntil(e.target.value)}/></label>
            <label className={label}>{t('Участников', 'People')}<input type="number" required inputMode="numeric" min={1} max={requestLimits.eventGuests} className={plain} value={people || ''} onChange={e => setPeople(number(e.target.value))}/></label>
            <label className={label}>{t('Нужно номеров', 'Rooms needed')}<input type="number" inputMode="numeric" min={0} max={requestLimits.rooms} placeholder="0" className={plain} value={event.rooms || ''} onChange={e => setEvent({...event, rooms: number(e.target.value)})}/></label>
          </div>
          <Chips name={id + '-seating'} label={t('Рассадка', 'Seating')} value={[event.seating]} onChange={seating => setEvent({...event, seating})} options={(offered.length ? offered : seatings).map(x => [x.id, t(x.ru, x.en)] as const)}/>
          {people > 0 && (hall ? <div role="status" className="rounded-card bg-confirmed-50 p-4">
              <p className="font-semibold text-confirmed">{t('Подходит', 'This fits:')} {wording(hall.name, hall.nameEn, lang)}, {t('до', 'up to')} {hall.seats[event.seating]} {t('человек', 'people')}</p>
              <p className="mt-1 text-sm text-body">{t('Свободен ли зал в эти даты, подтвердит отель.', 'The hotel confirms if it is free on these dates.')}</p>
            </div> : measured ? <p role="status" className="rounded-card bg-ochre-50 p-4 text-ochre">{t('Зала на столько человек при такой рассадке нет. Отправьте запрос: предложим другой вариант.', 'No space seats this many people this way. Send the request: we will suggest another option.')}</p> : null)}
          <Chips many name={id + '-needs'} label={t('Что понадобится', 'What you will need')} value={event.needs} onChange={need => setEvent({...event, needs: event.needs.includes(need) ? event.needs.filter(x => x !== need) : [...event.needs, need]})}
            options={eventNeeds.map(x => [x.id, t(x.ru, x.en)] as const)}/>
          <label className={label}>{t('Подробности', 'Details')}<textarea rows={2} maxLength={requestLimits.wishes} className={plain + ' py-3'} placeholder={t('Программа, меню, пожелания', 'Programme, menu, wishes')} value={wishes} onChange={e => setWishes(e.target.value)}/></label>
        </> : <>
          {!!venue.treatments?.length && <fieldset className="space-y-2">
            <legend className="mb-2 text-base font-semibold">{t('Процедура', 'Treatment')}</legend>
            {venue.treatments.map(x => <label key={x.id} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-card border border-line bg-white px-4 py-3 has-checked:border-brand has-checked:ring-1 has-checked:ring-brand">
              <input type="radio" name={id + '-treatment'} className="size-5 shrink-0 accent-brand" checked={treatment === x.id} onChange={() => { pick(x.id); setWhen({...when, time: ''}) }}/>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{wording(x.name, x.nameEn, lang)}</span><span className="block text-sm text-muted">{x.minutes} {t('минут', 'minutes')}</span></span>
              <span className="shrink-0 font-semibold tabular-nums">{x.thb ? thb(x.thb) : t('По запросу', 'On request')}</span>
            </label>)}
          </fieldset>}
          <WhenFields value={when} onChange={patch => setWhen(now => ({...now, ...patch}))} destinationId={destinationId} rules={rules} minutes={chosen?.minutes} name={id}/>
          <label className={label}>{t('Пожелания, если есть', 'Wishes, if any')}<textarea rows={1} maxLength={requestLimits.wishes} className={plain + ' py-3'} placeholder={kind === 'table' ? t('Например, стол на террасе', 'For example, a table on the terrace') : ''} value={wishes} onChange={e => setWishes(e.target.value)}/></label>
        </>}
        {member ? <p className="rounded-card bg-mist p-4 text-base">{t('Ответ придёт в Ваш личный кабинет.', 'The answer comes to your account.')}</p>
          : <GuestContactFields contact={contact} id={id + '-contact'} busy={busy} signIn={session ? () => { close(); void session.signIn() } : undefined}/>}
        {problem && <p role="alert" className="text-base text-danger">{problem}</p>}
        <button type="submit" disabled={busy} className={button.primary + ' w-full'}>{busy ? t('Отправляем…', 'Sending…') : send}</button>
        <p className="text-sm text-muted">{note}</p>
      </div>
    </form>
  </dialog>
}
