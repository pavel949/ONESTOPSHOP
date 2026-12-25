import {hasAmenity, STAY_AMENITIES} from './stayAmenities'

/** What a hotel has besides its rooms. One record feeds the hotel page now and other catalogues later. */
export const placeKinds = [
  {id: 'restaurant', ru: 'Ресторан, бар', en: 'Restaurant or bar', actions: ['table', 'none']},
  {id: 'hall', ru: 'Зал, площадка', en: 'Event space', actions: ['event']},
  {id: 'spa', ru: 'Спа, массаж', en: 'Spa', actions: ['time', 'included', 'paid']},
  {id: 'pool', ru: 'Бассейн', en: 'Pool', actions: ['included', 'paid']},
  {id: 'gym', ru: 'Спортзал', en: 'Gym', actions: ['included', 'paid']},
  {id: 'kids', ru: 'Для детей', en: 'For children', actions: ['included', 'paid']},
  {id: 'transport', ru: 'Трансфер, шаттл', en: 'Shuttle or transfer', actions: ['included', 'paid']},
  {id: 'other', ru: 'Другое', en: 'Other', actions: ['included', 'paid', 'none']},
] as const
export type PlaceKind = typeof placeKinds[number]['id']
export type PlaceAction = 'table' | 'event' | 'time' | 'included' | 'paid' | 'none'
export const seatings = [
  {id: 'theatre', ru: 'Театр', en: 'Theatre'}, {id: 'classroom', ru: 'Класс', en: 'Classroom'}, {id: 'banquet', ru: 'Банкет', en: 'Banquet'},
  {id: 'ushape', ru: 'Буквой П', en: 'U-shape'}, {id: 'reception', ru: 'Фуршет', en: 'Reception'},
] as const
export type Seating = typeof seatings[number]['id']
/** One line of a spa price list. No price means it is agreed with the guest. */
export type Treatment = {id: string, name: string, nameEn: string, minutes: number, thb: number | null}
/** When and how many a place takes. No hours means the guest types the time and a person checks it. */
export type BookingRules = {from: string, to: string, step: number, notice: number, max: number}
/** Who answers at the place. Never leaves the server except to an administrator. */
export type PlaceDesk = {whatsapp: string, lang: 'en' | 'th' | 'ru', answers: boolean}
export type HotelPlace = {
  id: string, kind: PlaceKind, action: PlaceAction, name: string, nameEn: string, about: string, aboutEn: string,
  hours: string, photo: string, outsiders: boolean, areaSqm: number | null, seats: Partial<Record<Seating, number>>,
  booking?: BookingRules, treatments?: Treatment[], desk?: PlaceDesk, /** Shown in the catalogue. Counts only when the place takes outside guests. */ listed?: boolean,
}
export type HotelCard = {places: HotelPlace[], strengths: string[]}
export type Fact = {id: string, ru: string, en: string}

export const limits = {places: 30, strengths: 3, name: 80, about: 400, hours: 60, photo: 1000, treatments: 40}
export const openRules: BookingRules = {from: '', to: '', step: 30, notice: 0, max: 0}
export const newDesk: PlaceDesk = {whatsapp: '', lang: 'en', answers: true}
/** Places a guest can send a request to. */
export const bookable = (p: Pick<HotelPlace, 'action'>) => p.action === 'table' || p.action === 'time' || p.action === 'event'
export const placeKind = (id: PlaceKind) => placeKinds.find(k => k.id === id)!
export const newPlace = (id: string, kind: PlaceKind): HotelPlace => ({id, kind, action: placeKind(kind).actions[0], name: '', nameEn: '', about: '', aboutEn: '',
  hours: '', photo: '', outsiders: false, areaSqm: null, seats: {}})
export const largestSeating = (place: HotelPlace) => Math.max(0, ...Object.values(place.seats))
/** Guests read the other language rather than an empty line. */
export const wording = (ru: string, en: string, lang: string) => lang === 'ru' ? ru || en : en || ru

const clock = /^([01]\d|2[0-3]):[0-5]\d$/
function readBooking(raw: Partial<BookingRules>, bad: (field: string) => never): BookingRules {
  const from = String(raw.from ?? ''), to = String(raw.to ?? ''), {step, notice, max} = raw as BookingRules
  if ((from || to) && (!clock.test(from) || !clock.test(to) || from === to)) return bad('booking')
  if (![15, 30, 60, 90, 120].includes(step)) return bad('step')
  if (!Number.isInteger(notice) || notice < 0 || notice > 168) return bad('notice')
  if (!Number.isInteger(max) || max < 0 || max > 100) return bad('max')
  return {from, to, step, notice, max}
}
function readTreatments(raw: unknown, bad: (field: string) => never): Treatment[] {
  if (!Array.isArray(raw) || raw.length > limits.treatments) return bad('treatments')
  const ids = new Set<string>()
  return raw.map((t: Partial<Treatment> | null) => {
    const id = String(t?.id ?? ''), name = String(t?.name ?? '').trim(), nameEn = String(t?.nameEn ?? '').trim(), minutes = t?.minutes, thb = t?.thb ?? null
    if (!/^[\w-]{1,40}$/.test(id) || ids.has(id) || (!name && !nameEn) || name.length > limits.name || nameEn.length > limits.name) return bad('treatments')
    if (!Number.isInteger(minutes) || minutes! < 5 || minutes! > 720) return bad('minutes')
    if (thb !== null && (!Number.isInteger(thb) || thb < 1 || thb > 1_000_000)) return bad('thb')
    ids.add(id)
    return {id, name, nameEn, minutes: minutes!, thb}
  })
}
function readDesk(raw: Partial<PlaceDesk>, bad: (field: string) => never): PlaceDesk {
  const whatsapp = String(raw.whatsapp ?? '').replace(/[^\d+]/g, '')
  if (whatsapp && !/^\+?[1-9]\d{7,14}$/.test(whatsapp)) return bad('whatsapp')
  return {whatsapp: whatsapp && '+' + whatsapp.replace('+', ''), lang: raw.lang === 'th' || raw.lang === 'ru' ? raw.lang : 'en', answers: raw.answers !== false}
}
/** What a guest's browser may receive: the place without its private contact. */
export const publicPlaces = (places: readonly HotelPlace[]): HotelPlace[] => places.map(({desk: _desk, ...place}) => place)

/** Same check in the editor and on the server. Throws `field:place index`, so the editor can point at the line. */
export function parseHotelCard(raw: unknown): HotelCard {
  const input = raw as {places?: unknown, strengths?: unknown} | null
  if (!input || !Array.isArray(input.places) || input.places.length > limits.places || !Array.isArray(input.strengths)) throw Error('card')
  const ids = new Set<string>()
  const places = input.places.map((value: Partial<HotelPlace> | null, i): HotelPlace => {
    const bad: (field: string) => never = field => { throw Error(field + ':' + i) }
    if (!value || typeof value !== 'object') return bad('place')
    const line = (field: 'name' | 'nameEn' | 'about' | 'aboutEn' | 'hours' | 'photo', max: number) => {
      const text = value[field] ?? ''
      return typeof text === 'string' && text.trim().length <= max ? text.trim() : bad(field)
    }
    const id = String(value.id ?? '')
    if (!/^[\w-]{1,40}$/.test(id) || ids.has(id)) return bad('place')
    ids.add(id)
    const kind = placeKinds.find(k => k.id === value.kind)
    if (!kind) return bad('place')
    if (!(kind.actions as readonly string[]).includes(value.action ?? '')) return bad('action')
    const name = line('name', limits.name), nameEn = line('nameEn', limits.name)
    if (!name && !nameEn) return bad('name')
    const photo = line('photo', limits.photo)
    if (photo && !/^(https:\/\/[^\s"'<>]+|\/(bang|demo)\/[\w./-]+)$/.test(photo)) return bad('photo')
    const seats: HotelPlace['seats'] = {}
    let areaSqm: number | null = null
    if (kind.id === 'hall') {
      for (const {id: seating} of seatings) {
        const count = value.seats?.[seating]
        if (count === undefined || count === null) continue
        if (!Number.isInteger(count) || count < 1 || count > 5000) return bad('seats')
        seats[seating] = count
      }
      if (value.areaSqm !== undefined && value.areaSqm !== null) {
        if (!Number.isFinite(value.areaSqm) || value.areaSqm <= 0 || value.areaSqm > 100000) return bad('area')
        areaSqm = value.areaSqm
      }
    }
    const takes = bookable({action: value.action!}), timed = takes && value.action !== 'event'
    return {id, kind: kind.id, action: value.action!, name, nameEn, about: line('about', limits.about), aboutEn: line('aboutEn', limits.about),
      hours: line('hours', limits.hours), photo, outsiders: value.outsiders === true, areaSqm, seats,
      ...(timed && value.booking ? {booking: readBooking(value.booking, bad)} : {}),
      ...(value.action === 'time' && value.treatments !== undefined ? {treatments: readTreatments(value.treatments, bad)} : {}),
      ...(takes && value.desk ? {desk: readDesk(value.desk, bad)} : {}),
      ...(takes && value.outsiders === true && value.listed === true ? {listed: true} : {})}
  })
  // A strength always points at a filled fact: removing the place removes the claim.
  const strengths = [...new Set(input.strengths)].filter((id): id is string => typeof id === 'string'
    && (id.startsWith('place:') ? ids.has(id.slice(6)) : /^fact:[\w-]{1,40}$/.test(id)))
  if (strengths.length > limits.strengths) throw Error('strengths')
  return {places, strengths}
}

/** Guests choose a room category here, and the page leads with rooms and what the hotel has. */
export const isHotel = (p: {listingScope?: string, propertyClass?: string}) =>
  p.listingScope === 'hotel' || p.listingScope === 'full_resort' || (!p.listingScope && (p.propertyClass === 'hotel' || p.propertyClass === 'resort'))

const resort = 'layantara-villa-resort'
const resortFacts: Fact[] = [
  {id: 'fact:own-pool', ru: 'У каждой виллы свой бассейн и сад', en: 'Every villa has its own pool and garden'},
  {id: 'fact:whole', ru: 'Можно занять весь курорт: 39 вилл', en: 'You can book the whole resort: 39 villas'},
]
/** Facts already in the listing itself. */
export const propertyFacts = (id: string, amenities: readonly string[] = []): Fact[] => id === resort ? resortFacts
  : STAY_AMENITIES.filter(a => hasAmenity(amenities, a.id)).map(a => ({id: 'fact:' + a.id, ru: a.ru, en: a.en}))

const placeFact = (p: HotelPlace): Fact => {
  const people = p.kind === 'hall' ? largestSeating(p) : 0
  return {id: 'place:' + p.id, ru: wording(p.name, p.nameEn, 'ru') + (people ? ', до ' + people + ' человек' : ''),
    en: wording(p.name, p.nameEn, 'en') + (people ? ', up to ' + people + ' people' : '')}
}
export const strengthOptions = (card: HotelCard, facts: Fact[]): Fact[] => [...card.places.filter(p => p.name || p.nameEn).map(placeFact),
  // The place says more than the ticked amenity, so the guest is not told the same thing twice.
  ...facts.filter(f => !card.places.some(p => 'fact:' + p.kind === f.id))]
export function strengthsOf(card: HotelCard, facts: Fact[]): Fact[] {
  const options = strengthOptions(card, facts)
  return card.strengths.map(id => options.find(o => o.id === id)).filter((f): f is Fact => !!f)
}

/** Amenities ticked in the listing that have no place yet. */
export const suggestedKinds = (amenities: readonly string[], places: HotelPlace[]): PlaceKind[] => ([
  ['pool', /pool|бассейн/i, /private|частн|fence/i], ['gym', /\bgym\b|fitness|спортзал|фитнес/i], ['spa', /\bspa\b|спа\b/i], ['kids', /kids|детск/i],
  ['restaurant', /restaurant|ресторан|\bbar\b/i], ['transport', /shuttle|шаттл/i],
] as [PlaceKind, RegExp, RegExp?][]).filter(([kind, yes, no]) => !places.some(p => p.kind === kind) && amenities.some(a => yes.test(a) && !no?.test(a))).map(([kind]) => kind)

/** Facts the resort page already showed. They stay until an administrator saves the card. */
export const defaultHotelCard = (id: string): HotelCard => id !== resort ? {places: [], strengths: []} : {
  places: [
    {...newPlace('restaurant', 'restaurant'), name: 'Ресторан у бассейна', nameEn: 'Poolside restaurant', photo: '/bang/homes/layantara-3.webp',
      about: 'Открытая терраса. Завтрак входит в проживание до 29 ночей.', aboutEn: 'An open terrace. Breakfast is included for stays of up to 29 nights.'},
    {...newPlace('pool', 'pool'), name: 'Общий бассейн', nameEn: 'Shared pool', photo: '/bang/homes/layantara-2.webp', about: 'Рядом с рестораном.', aboutEn: 'Next to the restaurant.'},
    {...newPlace('shuttle', 'transport'), name: 'Шаттл до пляжа Лаян', nameEn: 'Shuttle to Layan Beach', photo: '/bang/homes/layantara-4.webp', about: 'Около 7 минут в пути.', aboutEn: 'About 7 minutes each way.'},
  ],
  strengths: ['fact:own-pool', 'place:restaurant', 'fact:whole'],
}
