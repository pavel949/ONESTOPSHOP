import {destinationDay, destinationZone} from './destinationClock'
import {largestSeating, seatings, type BookingRules, type HotelPlace, type Seating, type Treatment} from './hotelCard'

/** A table, a time in the spa or an event. One request, whichever page it came from. */
export const requestKinds = ['table', 'time', 'event'] as const
export type RequestKind = typeof requestKinds[number]
export type RequestState = 'asked' | 'offered' | 'accepted' | 'confirmed' | 'declined' | 'cancelled'
export const eventTypes = [
  {id: 'conference', ru: 'Конференция', en: 'Conference'}, {id: 'team', ru: 'Встреча команды', en: 'Team meeting'},
  {id: 'wedding', ru: 'Свадьба', en: 'Wedding'}, {id: 'party', ru: 'Праздник', en: 'Celebration'}, {id: 'other', ru: 'Другое', en: 'Other'},
] as const
export const eventNeeds = [
  {id: 'coffee', ru: 'Кофе-брейки', en: 'Coffee breaks'}, {id: 'dinner', ru: 'Ужин', en: 'Dinner'}, {id: 'screen', ru: 'Экран и звук', en: 'Screen and sound'},
  {id: 'transfer', ru: 'Трансфер', en: 'Transfer'}, {id: 'interpreter', ru: 'Переводчик', en: 'Interpreter'},
] as const
export type EventType = typeof eventTypes[number]['id']
export type EventNeed = typeof eventNeeds[number]['id']

/** What the guest chose. Everything else in the saved request comes from the server. */
export type Ask = {
  kind: RequestKind, date: string, time: string, until: string, guests: number, wishes: string
  treatment?: string, event?: {type: EventType, seating: Seating, needs: EventNeed[], rooms: number}
}
export type OfferLine = {title: string, details: string, thb: number}
/** `holdUntil` is local time of the place: 2027-01-03T18:00. */
export type Offer = {lines: OfferLine[], prepayPct: number, holdUntil: string, payee: 'myuno' | 'hotel', cancellation: string}
export type PlaceRequest = Omit<Ask, 'treatment'> & {
  state: RequestState, revision: number, lang: 'ru' | 'en'
  /** `hotel:<hotel>:<place>`, `catalog:<offer>` or `guide:<card>` */
  venue: string, days: string[]
  place: string, placeEn: string, hotel: string, map: string, photo: string, destinationId: string
  treatment?: Treatment, alt?: {date: string, time: string}, offer?: Offer
  /** The guest does not know the answer yet: no account, and the page has not been opened since. */
  untold: boolean
  /** The place has to hear what the guest decided. */
  tellPlace: boolean
  /** The place was asked, and by whom the last answer was given. */
  askedPlace: boolean, answeredBy: '' | 'myuno' | 'place'
  question: string, reply?: {question: string, text: string}, changedAt: number, open: boolean
}

export const requestLimits = {wishes: 500, question: 1000, guests: 100, eventGuests: 5000, rooms: 500, eventDays: 14, aheadDays: 730, lines: 30, thb: 100_000_000}
const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME = /^([01]\d|2[0-3]):[0-5]\d$/
export const isDay = (v: unknown): v is string => typeof v === 'string' && DAY.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v
export const isTime = (v: unknown): v is string => typeof v === 'string' && TIME.test(v)
export const addDays = (day: string, n: number) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const clock = (n: number) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0')

/** Local date and time where the place is. The guest's own zone must not move the booking. */
export function localNow(destinationId: string, now = new Date()) {
  const time = new Intl.DateTimeFormat('en-GB', {timeZone: destinationZone(destinationId), hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(now)
  return {day: destinationDay(destinationId, now), time}
}
/** Minutes from now until a local date and time of the place. */
const ahead = (destinationId: string, date: string, time: string, now: Date) => {
  const at = localNow(destinationId, now)
  return (Date.parse(date + 'T00:00:00Z') - Date.parse(at.day + 'T00:00:00Z')) / 60000 + minutes(time) - minutes(at.time)
}
/** The last start: a treatment has to end before closing. A bar that closes after midnight takes guests until 23:59 of the same day. */
const lastStart = (rules: BookingRules, length: number) => {
  const close = minutes(rules.to) <= minutes(rules.from) ? 24 * 60 : minutes(rules.to)
  return length > 0 ? close - length : close - Math.min(rules.step, 60)
}
export function timeOptions(rules: BookingRules, destinationId: string, date: string, length = 0, now = new Date()): string[] {
  if (!isTime(rules.from) || !isTime(rules.to) || !isDay(date) || rules.step < 5) return []
  const out: string[] = []
  for (let at = minutes(rules.from); at <= lastStart(rules, length); at += rules.step)
    if (ahead(destinationId, date, clock(at), now) >= Math.max(1, rules.notice * 60)) out.push(clock(at))
  return out
}

export type AskProblem = 'date' | 'past' | 'time' | 'notice' | 'hours' | 'guests' | 'max' | 'until' | 'treatment' | 'event' | 'wishes'
type Venue = {destinationId: string, rules: BookingRules, treatments?: readonly Treatment[]}
/** One check for the form and the server. The guest sees the reason before sending. */
export function askProblem(ask: Ask, venue: Venue, now = new Date()): AskProblem | '' {
  const {rules, destinationId} = venue, event = ask.kind === 'event', today = localNow(destinationId, now).day
  if (!isDay(ask.date) || ask.date > addDays(today, requestLimits.aheadDays)) return 'date'
  if (ask.date < today) return 'past'
  if (!Number.isInteger(ask.guests) || ask.guests < 1 || ask.guests > (event ? requestLimits.eventGuests : requestLimits.guests)) return 'guests'
  if (ask.wishes.length > requestLimits.wishes) return 'wishes'
  if (event) {
    if (!isDay(ask.until) || ask.until < ask.date || ask.until >= addDays(ask.date, requestLimits.eventDays)) return 'until'
    const e = ask.event
    if (!e || !eventTypes.some(x => x.id === e.type) || !seatings.some(x => x.id === e.seating) || !e.needs.every(n => eventNeeds.some(x => x.id === n))
      || !Number.isInteger(e.rooms) || e.rooms < 0 || e.rooms > requestLimits.rooms) return 'event'
    return ''
  }
  if (!isTime(ask.time)) return 'time'
  const treatment = ask.treatment ? venue.treatments?.find(x => x.id === ask.treatment) : undefined
  if (venue.treatments?.length ? !treatment : !!ask.treatment) return 'treatment'
  const left = ahead(destinationId, ask.date, ask.time, now)
  if (left < 1) return 'past'
  if (left < rules.notice * 60) return 'notice'
  if (rules.max && ask.guests > rules.max) return 'max'
  if (isTime(rules.from) && isTime(rules.to)
    && (minutes(ask.time) < minutes(rules.from) || minutes(ask.time) > (treatment ? lastStart(rules, treatment.minutes) : lastStart({...rules, step: 1}, 0)))) return 'hours'
  return ''
}
/** Reads what a browser sent. Null for anything that is not a request at all; wrong values are left for `askProblem`. */
export function readAsk(raw: unknown): Ask | null {
  const v = raw as Record<string, any> | null
  if (!v || typeof v !== 'object' || !requestKinds.includes(v.kind)) return null
  const text = (x: unknown) => typeof x === 'string' ? x.trim() : ''
  const event = v.kind === 'event', e = v.event ?? {}
  return {kind: v.kind, date: text(v.date), time: event ? '' : text(v.time), until: event ? text(v.until) : '', guests: v.guests, wishes: text(v.wishes),
    ...(v.kind === 'time' && v.treatment ? {treatment: text(v.treatment)} : {}),
    ...(event ? {event: {type: e.type, seating: e.seating, needs: Array.isArray(e.needs) ? [...new Set<EventNeed>(e.needs)].slice(0, 10) : [], rooms: e.rooms ?? 0}} : {})}
}

/** The hall the guest opened if it is large enough, otherwise the smallest one that is. */
export function suggestHall(places: readonly HotelPlace[], seating: Seating, guests: number, opened = ''): HotelPlace | undefined {
  const fits = places.filter(p => p.kind === 'hall' && (p.seats[seating] ?? 0) >= guests)
  return fits.find(p => p.id === opened) ?? fits.sort((a, b) => a.seats[seating]! - b.seats[seating]! || largestSeating(a) - largestSeating(b))[0]
}

export function datesBetween(from: string, until: string): string[] {
  const out: string[] = []
  for (let day = from; day <= (until || from) && out.length < requestLimits.eventDays; day = addDays(day, 1)) out.push(day)
  return out
}

// ---- Offer for an event ----
export const offerTotal = (offer: Offer) => offer.lines.reduce((sum, line) => sum + line.thb, 0)
export const prepayment = (offer: Offer) => Math.round(offerTotal(offer) * offer.prepayPct / 100)
/** Throws the field to correct, so the builder can point at it. */
export function readOffer(raw: unknown, destinationId: string, now = new Date()): Offer {
  const v = raw as Partial<Offer> | null
  if (!v || !Array.isArray(v.lines) || !v.lines.length || v.lines.length > requestLimits.lines) throw Error('lines')
  const lines = v.lines.map((line, i): OfferLine => {
    const title = typeof line?.title === 'string' ? line.title.trim() : '', details = typeof line?.details === 'string' ? line.details.trim() : ''
    if (!title || title.length > 120 || details.length > 300) throw Error('title:' + i)
    if (!Number.isInteger(line.thb) || line.thb < 0 || line.thb > requestLimits.thb) throw Error('thb:' + i)
    return {title, details, thb: line.thb}
  })
  const prepayPct = v.prepayPct as number, cancellation = typeof v.cancellation === 'string' ? v.cancellation.trim() : ''
  if (!Number.isInteger(prepayPct) || prepayPct < 0 || prepayPct > 100) throw Error('prepayPct')
  const [day, time] = String(v.holdUntil ?? '').split('T')
  if (!isDay(day) || !isTime(time) || ahead(destinationId, day, time, now) < 1) throw Error('holdUntil')
  if (v.payee !== 'myuno' && v.payee !== 'hotel') throw Error('payee')
  // The guest agrees to these words, so an offer without them cannot be sent.
  if (cancellation.length < 3 || cancellation.length > 2000) throw Error('cancellation')
  if (!lines.some(line => line.thb > 0)) throw Error('thb:0')
  return {lines, prepayPct, holdUntil: day + 'T' + time, payee: v.payee, cancellation}
}
/** The hall is taken by a confirmed event, and by an agreed one until its prepayment deadline. */
export function holdsHall(r: Pick<PlaceRequest, 'state' | 'offer' | 'destinationId'>, now = new Date()) {
  if (r.state === 'confirmed') return true
  return r.state === 'accepted' && !holdExpired(r, now)
}
export function holdExpired(r: Pick<PlaceRequest, 'state' | 'offer' | 'destinationId'>, now = new Date()) {
  if (r.state !== 'accepted' && !(r.state === 'offered' && r.offer)) return false
  const [day, time] = (r.offer?.holdUntil ?? '').split('T')
  return !isDay(day) || !isTime(time) || ahead(r.destinationId, day, time, now) < 1
}

// ---- What may happen next ----
export type Actor = 'guest' | 'team' | 'place'
export type RequestAction =
  | {type: 'confirm'} | {type: 'other', date: string, time: string} | {type: 'full'} | {type: 'offer', offer: Offer} | {type: 'paid'}
  | {type: 'accept'} | {type: 'again', date: string, time: string, guests: number} | {type: 'agree'} | {type: 'cancel'}
  | {type: 'question', text: string} | {type: 'reply', text: string} | {type: 'told'} | {type: 'place-asked'} | {type: 'place-told'}
const allowed: Record<Actor, readonly RequestAction['type'][]> = {
  guest: ['accept', 'again', 'agree', 'cancel', 'question'],
  team: ['confirm', 'other', 'full', 'offer', 'paid', 'cancel', 'told', 'reply', 'place-asked', 'place-told'],
  place: ['confirm', 'other', 'full'],
}
export const canAct = (r: PlaceRequest, type: RequestAction['type'], by: Actor): boolean => {
  if (!allowed[by].includes(type)) return false
  const event = r.kind === 'event', live = !['declined', 'cancelled'].includes(r.state)
  switch (type) {
    case 'confirm': return !event && r.state === 'asked'
    case 'other': case 'full': return (type === 'full' || !event) && (r.state === 'asked' || r.state === 'offered')
    case 'offer': return event && ['asked', 'offered', 'accepted'].includes(r.state)
    case 'paid': return event && r.state === 'accepted'
    case 'accept': return !event && r.state === 'offered' && !!r.alt
    case 'again': return !event && (r.state === 'offered' || r.state === 'declined')
    case 'agree': return event && r.state === 'offered' && !!r.offer
    case 'question': return live
    case 'reply': return !!r.question
    case 'told': return r.untold
    case 'place-told': return r.tellPlace
    default: return live
  }
}
const step = (r: PlaceRequest): PlaceRequest => ({...r, open: isOpen(r)})
/** Next state of the request. Throws `state` when the step is no longer possible; the caller checks dates, prices and who asks. */
export const advance = (r: PlaceRequest, action: RequestAction, by: Actor, now = Date.now()): PlaceRequest => step(move(r, action, by, now))
function move(r: PlaceRequest, action: RequestAction, by: Actor, now: number): PlaceRequest {
  if (!canAct(r, action.type, by)) throw Error('state')
  const {alt: _alt, ...base} = r
  const next = {...base, revision: r.revision + 1, changedAt: now}
  const answered = {untold: true, answeredBy: by === 'place' ? 'place' as const : 'myuno' as const, question: '', tellPlace: false}
  // The guest has just read the page, so nothing is left to tell them.
  const decided = {untold: false, tellPlace: r.askedPlace || r.answeredBy !== ''}
  switch (action.type) {
    case 'confirm': return {...next, ...answered, state: 'confirmed'}
    case 'other': return {...next, ...answered, state: 'offered', alt: {date: action.date, time: action.time}}
    case 'full': return {...next, ...answered, state: 'declined'}
    case 'offer': return {...next, ...answered, state: 'offered', offer: action.offer}
    case 'paid': return {...next, ...answered, state: 'confirmed', tellPlace: true}
    case 'accept': return {...next, ...decided, state: 'confirmed', date: r.alt!.date, time: r.alt!.time, days: [r.alt!.date]}
    case 'again': return {...next, state: 'asked', date: action.date, time: action.time, guests: action.guests, days: [action.date], untold: false, tellPlace: false, askedPlace: false, answeredBy: ''}
    // Nothing to prepay: the guest's consent is the last step.
    case 'agree': return prepayment(r.offer!) > 0 ? {...next, ...decided, state: 'accepted', tellPlace: false} : {...next, ...decided, state: 'confirmed', tellPlace: true}
    case 'cancel': return by === 'guest' ? {...next, ...decided, state: 'cancelled'} : {...next, ...answered, state: 'cancelled', tellPlace: r.askedPlace || r.answeredBy === 'place'}
    case 'question': return {...r, untold: false, question: action.text, changedAt: now}
    case 'reply': return {...r, question: '', reply: {question: r.question, text: action.text}, changedAt: now}
    case 'told': return {...r, untold: false}
    case 'place-asked': return {...r, askedPlace: true}
    case 'place-told': return {...r, tellPlace: false}
  }
}
/** Status of the enquiry the request lives in: accounts, trip plan and CRM read this one. It closes only after the guest knows. */
export const enquiryStatus = ({state, untold}: Pick<PlaceRequest, 'state' | 'untold'>) => state === 'asked' ? 'new' as const : state === 'confirmed' ? 'scheduled' as const
  : (state === 'declined' || state === 'cancelled') && !untold ? 'closed' as const : 'replied' as const
/** Somebody still has something to do: answer, tell the guest, tell the place, check a payment. */
export const isOpen = (r: PlaceRequest) => ['asked', 'offered', 'accepted'].includes(r.state) || r.untold || r.tellPlace || !!r.question

/** What the team does now, one thing at a time: the guest first, then the place. `guest` means it is the guest's turn. */
export type Todo = 'tell' | 'question' | 'answer' | 'place' | 'guest' | ''
export const teamTodo = (r: PlaceRequest): Todo => r.untold ? 'tell' : r.question ? 'question' : r.state === 'asked' ? 'answer' : r.tellPlace ? 'place'
  : r.state === 'offered' || r.state === 'accepted' ? 'guest' : ''

/** How busy the place already is, from requests in myUNO only. */
export function placeLoad(rows: readonly {id: string, request: PlaceRequest}[], id: string, r: PlaceRequest, now = new Date()) {
  const same = rows.filter(x => x.id !== id && x.request.venue === r.venue && x.request.days.some(d => r.days.includes(d)))
  const booked = same.filter(x => x.request.kind !== 'event' && x.request.state === 'confirmed').map(x => x.request)
  const guests = (list: PlaceRequest[]) => list.reduce((sum, x) => sum + x.guests, 0)
  return {atTime: guests(booked.filter(x => x.time === r.time)), sameDay: guests(booked), events: same.filter(x => x.request.kind === 'event' && holdsHall(x.request, now)).length}
}

// ---- Words ----
export type Words = 'ru' | 'en' | 'th'
const tags: Record<Words, string> = {ru: 'ru-RU', en: 'en-GB', th: 'th-TH-u-ca-gregory'}
const at = (day: string) => new Date(day + 'T12:00:00Z')
export const dayText = (day: string, lang: Words, long = false) => {
  const text = new Intl.DateTimeFormat(tags[lang], {timeZone: 'UTC', weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short'}).format(at(day)).replace('.', '')
  return text[0].toUpperCase() + text.slice(1)
}
export const datesText = (from: string, until: string, lang: Words) => {
  const format = new Intl.DateTimeFormat(tags[lang], {timeZone: 'UTC', day: 'numeric', month: 'long'})
  return until && until !== from ? format.formatRange(at(from), at(until)).replace(/\s?[–-]\s?/, until.slice(0, 7) === from.slice(0, 7) ? '–' : ' – ') : format.format(at(from))
}
export const momentText = (local: string, lang: Words) => {
  const [day, time] = local.split('T')
  return datesText(day, '', lang) + ', ' + time
}
export const guestsText = (n: number, lang: Words, event = false) => {
  if (lang === 'th') return n + ' ท่าน'
  if (lang === 'en') return n + (event ? n === 1 ? ' person' : ' people' : n === 1 ? ' guest' : ' guests')
  const ten = n % 10, hundred = n % 100, few = ten > 1 && ten < 5 && (hundred < 12 || hundred > 14), one = ten === 1 && hundred !== 11
  return n + (event ? few ? ' человека' : ' человек' : one ? ' гость' : few ? ' гостя' : ' гостей')
}
type When = Pick<PlaceRequest, 'kind' | 'date' | 'time' | 'until' | 'guests'>
export const whenText = (r: When, lang: Words, long = false) => r.kind === 'event' ? datesText(r.date, r.until, lang) : dayText(r.date, lang, long) + ', ' + r.time
export const headline = (r: When, lang: Words) => whenText(r, lang) + ' · ' + guestsText(r.guests, lang, r.kind === 'event')
export const placeName = (r: Pick<PlaceRequest, 'place' | 'placeEn'>, lang: Words) => lang === 'ru' ? r.place || r.placeEn : r.placeEn || r.place
export const venueLine = (r: Pick<PlaceRequest, 'place' | 'placeEn' | 'hotel'>, lang: Words) => [placeName(r, lang), r.hotel].filter(Boolean).join(', ')
export const kindText = (kind: RequestKind, lang: 'ru' | 'en') => ({table: ['Стол', 'Table'], time: ['Спа', 'Spa'], event: ['Мероприятие', 'Event']} as const)[kind][lang === 'ru' ? 0 : 1]

/** «Кофе-брейки, ужин, трансфер»: chosen options in one line. */
export const optionNames = (list: readonly {id: string, ru: string, en: string}[], ids: readonly string[], lang: 'ru' | 'en') =>
  list.filter(x => ids.includes(x.id)).map((x, i) => { const name = lang === 'ru' ? x.ru : x.en; return i ? name[0].toLowerCase() + name.slice(1) : name }).join(', ')

/** First line of the saved request, for the thread, search and CRM. */
export function requestText(r: PlaceRequest): string {
  const lang = r.lang, ru = lang === 'ru', e = r.event
  const pick = <T extends {id: string, ru: string, en: string}>(list: readonly T[], id: string) => { const x = list.find(i => i.id === id); return x ? ru ? x.ru : x.en : '' }
  return [
    kindText(r.kind, lang) + ' · ' + venueLine(r, lang), headline(r, lang),
    r.treatment && (ru ? r.treatment.name || r.treatment.nameEn : r.treatment.nameEn || r.treatment.name) + ', ' + r.treatment.minutes + (ru ? ' мин' : ' min'),
    e && [pick(eventTypes, e.type), pick(seatings, e.seating), e.rooms ? (ru ? 'номеров: ' : 'rooms: ') + e.rooms : '', ...e.needs.map(n => pick(eventNeeds, n))].filter(Boolean).join(', '),
    r.wishes,
  ].filter(Boolean).join('\n')
}

/** Ready message for the guest. The owner may change it before sending. */
export function guestMessage(r: PlaceRequest, name: string, link: string): string {
  const ru = r.lang === 'ru', where = venueLine(r, r.lang), when = whenText(r, r.lang, true), people = guestsText(r.guests, r.lang, r.kind === 'event')
  const hello = name ? name + ', ' : '', upper = (s: string) => s && s[0].toUpperCase() + s.slice(1)
  const what = r.kind === 'table' ? ru ? 'стол' : 'your table' : r.kind === 'time' ? ru ? 'время' : 'your time' : ru ? 'мероприятие' : 'your event'
  const lines = r.state === 'confirmed' ? ru
    ? [`${hello}${what} ${r.kind === 'table' ? 'подтверждён' : 'подтверждено'}: ${where}. ${when}, ${people}.`, 'Маршрут, календарь и отмена на Вашей странице: ' + link]
    : [`${hello}${what} is confirmed: ${where}. ${when}, ${people}.`, 'Directions, calendar and cancellation are on your page: ' + link]
  : r.state === 'offered' && r.alt ? ru
    ? [`${hello}на ${r.time} мест уже нет. Есть ${what}: ${dayText(r.alt.date, 'ru', true)}, ${r.alt.time}, ${where}.`, 'Подтвердите или выберите другое время: ' + link]
    : [`${hello}${r.time} is no longer available. There is a place on ${dayText(r.alt.date, 'en', true)} at ${r.alt.time}, ${where}.`, 'Confirm it or choose another time: ' + link]
  : r.state === 'offered' ? ru
    ? [`${hello}предложение готово: ${where}, ${when}, ${people}.`, 'Состав, цены и условия: ' + link]
    : [`${hello}your offer is ready: ${where}, ${when}, ${people}.`, 'What is included, prices and terms: ' + link]
  : r.state === 'declined' ? ru
    ? [`${hello}к сожалению, мест нет: ${where}, ${when}.`, r.kind === 'event' ? 'Подробности: ' + link : 'Можно выбрать другое время: ' + link]
    : [`${hello}unfortunately there is no availability: ${where}, ${when}.`, r.kind === 'event' ? 'Details: ' + link : 'You can choose another time: ' + link]
  : r.state === 'cancelled' ? ru ? [`${hello}запрос отменён: ${where}, ${when}.`, 'Подробности: ' + link] : [`${hello}the request is cancelled: ${where}, ${when}.`, 'Details: ' + link]
  : [`${hello}${where}, ${when}.`, link]
  // Threads with an account show the page behind a button, so the text there carries no private link.
  return upper((link ? lines : lines.slice(0, 1)).join('\n\n'))
}

/** Message for the place. Never carries the guest's name or contact. `link` is empty when the place answers in chat. */
export function placeMessage(r: PlaceRequest, reference: string, link: string, lang: Words, purpose: 'ask' | 'tell'): string {
  const what = r.kind === 'event' ? {ru: 'Мероприятие', en: 'Event', th: 'งานอีเวนต์'} : r.kind === 'table' ? {ru: 'Стол', en: 'Table', th: 'โต๊ะ'} : {ru: 'Запись', en: 'Appointment', th: 'นัดหมาย'}
  const treatment = r.treatment && (lang === 'ru' ? r.treatment.name || r.treatment.nameEn : r.treatment.nameEn || r.treatment.name)
  const facts = [placeName(r, lang), [what[lang], treatment, whenText(r, lang), guestsText(r.guests, lang, r.kind === 'event')].filter(Boolean).join(', ')]
  const number = {ru: 'Запрос ', en: 'Request ', th: 'คำขอ '}[lang] + reference
  if (purpose === 'tell') {
    const text = r.state === 'cancelled' ? {ru: 'Гость отменил, место свободно.', en: 'Cancelled by the guest. The place is free again.', th: 'ลูกค้ายกเลิกแล้ว ที่ว่างอีกครั้ง'}
      : {ru: 'Подтверждено, ждём гостя.', en: 'Confirmed. Please keep the place for our guest.', th: 'ยืนยันแล้ว กรุณาเก็บที่ไว้ให้ลูกค้าของเรา'}
    return [...facts, text[lang], number].join('\n')
  }
  const ask = r.kind === 'event' ? {ru: 'Свободен ли зал в эти даты? Пришлите, пожалуйста, цены.', en: 'Is the space free on these dates? Please send your prices.', th: 'พื้นที่ว่างในวันดังกล่าวหรือไม่ กรุณาส่งราคาด้วย'}
    : {ru: 'Есть ли место?', en: 'Do you have availability?', th: 'มีที่ว่างหรือไม่'}
  const answer = {ru: 'Ответить без входа: ', en: 'Answer here, no login: ', th: 'ตอบที่นี่ ไม่ต้องเข้าสู่ระบบ: '}[lang]
  const wishes = r.wishes && r.kind !== 'event' ? {ru: 'Пожелания: ', en: 'Wishes: ', th: 'คำขอพิเศษ: '}[lang] + r.wishes : ''
  return [{ru: 'Здравствуйте.', en: 'Hello.', th: 'สวัสดี'}[lang], ...facts, wishes, ask[lang], link && answer + link, number].filter(Boolean).join('\n')
}

/** What the guest's page and the hotel's page receive. The hotel never gets the guest's name, contact or language. */
export type GuestView = Omit<PlaceRequest, 'untold' | 'tellPlace' | 'askedPlace' | 'answeredBy' | 'days' | 'open'>
export type PlaceView = Pick<PlaceRequest, 'kind' | 'state' | 'date' | 'time' | 'until' | 'guests' | 'wishes' | 'place' | 'placeEn' | 'hotel' | 'treatment' | 'alt' | 'destinationId' | 'revision'>
export function guestView({untold: _u, tellPlace: _p, askedPlace: _a, answeredBy: _b, days: _d, open: _o, ...r}: PlaceRequest): GuestView { return r }
export const placeView = (r: PlaceRequest): PlaceView => ({kind: r.kind, state: r.state, date: r.date, time: r.time, until: r.until, guests: r.guests, wishes: r.wishes,
  place: r.place, placeEn: r.placeEn, hotel: r.hotel, destinationId: r.destinationId, revision: r.revision, ...(r.treatment ? {treatment: r.treatment} : {}), ...(r.alt ? {alt: r.alt} : {})})

export const mapsLink = (map: string) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(map)
export const requestReference = (id: string) => id.slice(4, 8).toUpperCase() + '-' + id.slice(8, 12).toUpperCase()
export const linkPath = (token: string) => '/r/' + token
export const isLinkToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{32}$/.test(v)

/** The moment a local date and time of the place happens, for calendars. */
export function momentOf(destinationId: string, date: string, time: string): Date {
  const wall = Date.parse(date + 'T' + time + ':00Z')
  // Two passes settle the offset even next to a clock change.
  let at = wall
  for (let i = 0; i < 2; i++) { const local = localNow(destinationId, new Date(at)); at += wall - Date.parse(local.day + 'T' + local.time + ':00Z') }
  return new Date(at)
}
const inDay = ['в воскресенье', 'в понедельник', 'во вторник', 'в среду', 'в четверг', 'в пятницу', 'в субботу']
/** «в субботу, 26 декабря» */
export const onDay = (day: string, lang: 'ru' | 'en') => lang === 'ru' ? inDay[at(day).getUTCDay()] + ', ' + datesText(day, '', 'ru') : 'on ' + dayText(day, 'en', true)
