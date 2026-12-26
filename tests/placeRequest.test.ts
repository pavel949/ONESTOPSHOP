import test from 'node:test'
import assert from 'node:assert/strict'
import {newPlace, parseHotelCard, publicPlaces} from '../src/domain/hotelCard'
import {advance, askProblem, canAct, datesText, enquiryStatus, guestMessage, guestView, guestsText, headline, holdExpired, holdsHall, isOpen, offerTotal, optionNames, placeLoad, placeMessage, placeView, prepayment,
  readAsk, readOffer, requestText, suggestHall, teamTodo, timeOptions, eventNeeds, type Ask, type Offer, type PlaceRequest} from '../src/domain/placeRequest'

const now = new Date('2026-12-25T05:00:00Z') // noon in Phuket
const rules = {from: '18:00', to: '22:00', step: 30, notice: 2, max: 8}
const table: Omit<Ask, 'treatment'> = {kind: 'table', date: '2026-12-26', time: '19:30', until: '', guests: 2, wishes: 'Стол у воды'}
const venue = {destinationId: 'phuket', rules}
const saved = (patch: Partial<PlaceRequest> = {}): PlaceRequest => ({...table, state: 'asked', revision: 1, lang: 'ru', venue: 'hotel:resort:bar', days: ['2026-12-26'], place: 'Ресторан у бассейна', placeEn: 'Poolside restaurant',
  hotel: 'Layantara', map: 'Layantara', photo: '', destinationId: 'phuket', untold: false, tellPlace: false, askedPlace: false, answeredBy: '', question: '', changedAt: 0, open: true, ...patch})

test('times follow the clock of the place, its hours and its notice', () => {
  assert.deepEqual(timeOptions(rules, 'phuket', '2026-12-26', 0, now), ['18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30'])
  // Today at 17:00 in Phuket only what is two hours away is left, wherever the guest's phone is.
  assert.deepEqual(timeOptions(rules, 'phuket', '2026-12-25', 0, new Date('2026-12-25T10:00:00Z')), ['19:00', '19:30', '20:00', '20:30', '21:00', '21:30'])
  assert.deepEqual(timeOptions(rules, 'phuket', '2026-12-24', 0, now), [])
  assert.deepEqual(timeOptions({...rules, from: '', to: ''}, 'phuket', '2026-12-26', 0, now), [])
  // A 90 minute treatment ends before the spa closes; a bar that closes after midnight takes the whole evening.
  assert.equal(timeOptions({...rules, from: '10:00', to: '21:00', step: 60}, 'phuket', '2026-12-26', 90, now).at(-1), '19:00')
  assert.equal(timeOptions({...rules, from: '22:00', to: '02:00'}, 'phuket', '2026-12-26', 0, now).at(-1), '23:30')
})
test('a request is checked the same way in the form and on the server', () => {
  const problem = (patch: Partial<Ask>, v: Parameters<typeof askProblem>[1] = venue) => askProblem({...table, ...patch}, v, now)
  assert.equal(problem({}), '')
  assert.equal(problem({date: '2026-12-24'}), 'past')
  assert.equal(problem({date: '2026-02-30'}), 'date')
  assert.equal(problem({date: '2029-01-01'}), 'date')
  assert.equal(problem({time: '7pm'}), 'time')
  assert.equal(problem({time: '11:00', date: '2026-12-25'}), 'past')
  assert.equal(problem({time: '13:00', date: '2026-12-25'}), 'notice')
  assert.equal(problem({time: '15:00'}), 'hours')
  assert.equal(problem({guests: 9}), 'max')
  assert.equal(problem({guests: 0}), 'guests')
  assert.equal(problem({wishes: 'x'.repeat(501)}), 'wishes')
  const spa = {...venue, treatments: [{id: 'thai', name: 'Тайский массаж', nameEn: 'Thai massage', minutes: 90, thb: 1200}]}
  assert.equal(problem({kind: 'time'}, spa), 'treatment')
  assert.equal(problem({kind: 'time', treatment: 'thai', time: '20:30'}, spa), '')
  assert.equal(problem({kind: 'time', treatment: 'thai', time: '21:00'}, spa), 'hours')
  assert.equal(problem({treatment: 'thai'}), 'treatment')
  const event: Partial<Ask> = {kind: 'event', time: '', date: '2027-03-10', until: '2027-03-12', guests: 80, event: {type: 'conference', seating: 'theatre', needs: ['coffee'], rooms: 55}}
  assert.equal(problem(event), '')
  assert.equal(problem({...event, until: '2027-03-09'}), 'until')
  assert.equal(problem({...event, until: '2027-03-24'}), 'until')
  assert.equal(problem({...event, event: {...event.event!, rooms: -1}}), 'event')
})
test('only known fields of a request are read', () => {
  assert.equal(readAsk(null), null)
  assert.equal(readAsk({kind: 'house'}), null)
  assert.deepEqual(readAsk({...table, state: 'confirmed', untold: true}), table)
  assert.deepEqual(readAsk({kind: 'event', date: '2027-03-10', until: '2027-03-12', time: '10:00', guests: 80, event: {type: 'team', seating: 'banquet', needs: ['coffee', 'coffee'], price: 1}}),
    {kind: 'event', date: '2027-03-10', time: '', until: '2027-03-12', guests: 80, wishes: '', event: {type: 'team', seating: 'banquet', needs: ['coffee'], rooms: 0}})
})
test('the smallest hall that fits is offered, unless the opened one fits too', () => {
  const hall = (id: string, theatre: number, banquet = 0) => ({...newPlace(id, 'hall'), seats: {theatre, ...(banquet ? {banquet} : {})}})
  const halls = [hall('big', 300, 150), hall('small', 40), hall('mid', 120, 60), newPlace('bar', 'restaurant')]
  assert.equal(suggestHall(halls, 'theatre', 80)?.id, 'mid')
  assert.equal(suggestHall(halls, 'theatre', 80, 'big')?.id, 'big')
  assert.equal(suggestHall(halls, 'theatre', 80, 'small')?.id, 'mid')
  assert.equal(suggestHall(halls, 'banquet', 100)?.id, 'big')
  assert.equal(suggestHall(halls, 'theatre', 400), undefined)
})
test('confirm, tell, and what each side may do', () => {
  const confirmed = advance(saved(), {type: 'confirm'}, 'team', 5)
  assert.deepEqual([confirmed.state, confirmed.untold, confirmed.answeredBy, confirmed.revision, confirmed.open], ['confirmed', true, 'myuno', 2, true])
  assert.equal(enquiryStatus(confirmed), 'scheduled')
  const told = advance(confirmed, {type: 'told'}, 'team')
  assert.deepEqual([told.untold, told.open], [false, false])
  assert.throws(() => advance(told, {type: 'confirm'}, 'team'), /state/)
  assert.throws(() => advance(saved(), {type: 'confirm'}, 'guest'), /state/)
  assert.throws(() => advance(saved(), {type: 'cancel'}, 'place'), /state/)
  // Refused: the request stays in the queue until the guest knows.
  const full = advance(saved(), {type: 'full'}, 'place')
  assert.deepEqual([full.answeredBy, enquiryStatus(full), enquiryStatus(advance(full, {type: 'told'}, 'team'))], ['place', 'replied', 'closed'])
})
test('another time: the guest accepts it or asks again', () => {
  const offered = advance(saved({askedPlace: true}), {type: 'other', date: '2026-12-26', time: '20:30'}, 'place')
  assert.deepEqual([offered.state, offered.alt], ['offered', {date: '2026-12-26', time: '20:30'}])
  const accepted = advance(offered, {type: 'accept'}, 'guest')
  assert.deepEqual([accepted.state, accepted.time, accepted.alt, accepted.untold, accepted.tellPlace, isOpen(accepted)], ['confirmed', '20:30', undefined, false, true, true])
  const again = advance(offered, {type: 'again', date: '2026-12-27', time: '19:00', guests: 3}, 'guest')
  assert.deepEqual([again.state, again.days, again.guests, again.askedPlace, again.alt], ['asked', ['2026-12-27'], 3, false, undefined])
  const cancelled = advance(accepted, {type: 'cancel'}, 'guest')
  assert.deepEqual([cancelled.state, cancelled.tellPlace], ['cancelled', true])
  assert.equal(canAct(cancelled, 'question', 'guest'), false)
})
const offer: Offer = {lines: [{title: 'Зал на 3 дня', details: 'Большой зал', thb: 90000}, {title: 'Ужин', details: '80 человек', thb: 64001}], prepayPct: 50, holdUntil: '2027-01-03T18:00', payee: 'myuno', cancellation: 'Возврат за 30 дней'}
const event = saved({kind: 'event', time: '', date: '2027-03-10', until: '2027-03-12', days: ['2027-03-10', '2027-03-11', '2027-03-12'], guests: 80, event: {type: 'conference', seating: 'theatre', needs: ['coffee', 'dinner'], rooms: 55}})
test('an event goes offer, consent, prepayment, confirmation', () => {
  assert.throws(() => advance(event, {type: 'confirm'}, 'team'), /state/)
  const offered = advance(event, {type: 'offer', offer}, 'team')
  assert.deepEqual([offerTotal(offer), prepayment(offer), holdsHall(offered, now)], [154001, 77001, false])
  const accepted = advance(offered, {type: 'agree'}, 'guest')
  assert.deepEqual([accepted.state, holdsHall(accepted, now), holdExpired(accepted, now), holdExpired(accepted, new Date('2027-01-03T11:00:00Z')), holdsHall(accepted, new Date('2027-01-03T11:00:00Z'))], ['accepted', true, false, true, false])
  const paid = advance(accepted, {type: 'paid'}, 'team')
  assert.deepEqual([paid.state, paid.tellPlace, holdsHall(paid, new Date('2027-03-01T00:00:00Z'))], ['confirmed', true, true])
  // Nothing to prepay: the consent is the last step.
  assert.equal(advance(advance(event, {type: 'offer', offer: {...offer, prepayPct: 0}}, 'team'), {type: 'agree'}, 'guest').state, 'confirmed')
})
test('the queue shows the one next step, and an answered question leaves it', () => {
  assert.equal(teamTodo(saved()), 'answer')
  const asked = advance(saved(), {type: 'question', text: 'Есть меню для детей?'}, 'guest')
  assert.equal(teamTodo(asked), 'question')
  const replied = advance(asked, {type: 'reply', text: 'Да, пришлём его утром.'}, 'team')
  assert.deepEqual([replied.question, replied.reply, teamTodo(replied)], ['', {question: 'Есть меню для детей?', text: 'Да, пришлём его утром.'}, 'answer'])
  assert.equal(guestView(replied).reply?.text, 'Да, пришлём его утром.')
  assert.doesNotMatch(JSON.stringify(placeView(replied)), /детей|утром/)
  const confirmed = advance(replied, {type: 'confirm'}, 'team')
  assert.equal(teamTodo(confirmed), 'tell')
  assert.equal(teamTodo(advance(confirmed, {type: 'told'}, 'team')), '')
  assert.equal(teamTodo(saved({state: 'offered', open: true})), 'guest')
  assert.equal(teamTodo(saved({state: 'cancelled', tellPlace: true})), 'place')
  assert.equal(optionNames(eventNeeds, ['dinner', 'coffee'], 'ru'), 'Кофе-брейки, ужин')
})
test('an offer without prices, terms or a future deadline is refused with the field to correct', () => {
  const bad = (patch: Partial<Offer>) => { try { readOffer({...offer, ...patch}, 'phuket', now); return '' } catch (error) { return (error as Error).message } }
  assert.deepEqual(readOffer({...offer, extra: 1}, 'phuket', now), offer)
  assert.equal(bad({lines: []}), 'lines')
  assert.equal(bad({lines: [{title: '', details: '', thb: 1}]}), 'title:0')
  assert.equal(bad({lines: [{title: 'Зал', details: '', thb: 1.5}]}), 'thb:0')
  assert.equal(bad({lines: [{title: 'Зал', details: '', thb: 0}]}), 'thb:0')
  assert.equal(bad({prepayPct: 120}), 'prepayPct')
  assert.equal(bad({holdUntil: '2026-12-25T11:00'}), 'holdUntil')
  assert.equal(bad({cancellation: ' '}), 'cancellation')
  assert.equal(bad({payee: 'me' as never}), 'payee')
})
test('load counts confirmed guests at the hour and the day, and halls held by other events', () => {
  const rows = [
    {id: 'a', request: saved({state: 'confirmed', guests: 4})}, {id: 'b', request: saved({state: 'confirmed', guests: 2, time: '18:00'})},
    {id: 'c', request: saved({state: 'asked', guests: 7})}, {id: 'd', request: saved({state: 'confirmed', guests: 5, venue: 'hotel:resort:other'})}, {id: 'me', request: saved({state: 'confirmed'})},
  ]
  assert.deepEqual(placeLoad(rows, 'me', saved(), now), {atTime: 4, sameDay: 6, events: 0})
  const held = {...event, state: 'accepted' as const, offer}
  assert.equal(placeLoad([{id: 'x', request: held}], 'me', {...event, days: ['2027-03-12']}, now).events, 1)
  assert.equal(placeLoad([{id: 'x', request: held}], 'me', {...event, days: ['2027-03-13']}, now).events, 0)
})
test('words: dates, people and messages in the right language', () => {
  assert.equal(headline(saved(), 'ru'), 'Сб, 26 дек, 19:30 · 2 гостя')
  assert.equal(headline(saved(), 'en'), 'Sat 26 Dec, 19:30 · 2 guests')
  assert.equal(headline(event, 'ru'), '10–12 марта · 80 человек')
  assert.equal(datesText('2027-02-27', '2027-03-02', 'ru'), '27 февраля – 2 марта')
  assert.deepEqual([1, 2, 5, 11, 21, 22].map(n => guestsText(n, 'ru')), ['1 гость', '2 гостя', '5 гостей', '11 гостей', '21 гость', '22 гостя'])
  assert.equal(guestMessage({...saved(), state: 'confirmed'}, 'Анна', 'https://x/r/1'),
    'Анна, стол подтверждён: Ресторан у бассейна, Layantara. Суббота, 26 декабря, 19:30, 2 гостя.\n\nМаршрут, календарь и отмена на Вашей странице: https://x/r/1')
  assert.equal(guestMessage({...saved(), state: 'confirmed'}, '', ''), 'Стол подтверждён: Ресторан у бассейна, Layantara. Суббота, 26 декабря, 19:30, 2 гостя.')
  assert.match(requestText(event), /^Мероприятие · Ресторан у бассейна, Layantara\n10–12 марта · 80 человек\nКонференция, Театр, номеров: 55, Кофе-брейки, Ужин\n/)
})
test('the place never receives who the guest is or what else we know', () => {
  const r = saved({question: 'Мой номер +7 900', askedPlace: true})
  for (const lang of ['ru', 'en', 'th'] as const) {
    const text = placeMessage(r, 'A7C2-19B0', 'https://x/r/2', lang, 'ask')
    assert.match(text, /A7C2-19B0/); assert.match(text, /https:\/\/x\/r\/2/); assert.doesNotMatch(text, /900/)
  }
  assert.doesNotMatch(JSON.stringify(placeView(r)), /900|lang|askedPlace|offer/)
  assert.doesNotMatch(Object.keys(guestView(r)).join(), /askedPlace|tellPlace|untold|answeredBy/)
  const card = parseHotelCard({strengths: [], places: [{...newPlace('spa', 'spa'), name: 'Спа', outsiders: true, listed: true, booking: {...rules, to: '21:00'}, treatments: [{id: 't', name: 'Массаж', minutes: 60, thb: 900}], desk: {whatsapp: '+66 81 234 5678', lang: 'th', answers: true}}]})
  assert.equal(card.places[0].desk?.whatsapp, '+66812345678')
  assert.deepEqual([publicPlaces(card.places)[0].desk, publicPlaces(card.places)[0].listed], [undefined, true])
})
test('a place card with impossible rules points at the field', () => {
  const bad = (patch: object) => { try { parseHotelCard({strengths: [], places: [{...newPlace('spa', 'spa'), name: 'Спа', ...patch}]}); return '' } catch (error) { return (error as Error).message } }
  assert.equal(bad({booking: rules}), '')
  assert.equal(bad({booking: {...rules, from: '25:00'}}), 'booking:0')
  assert.equal(bad({booking: {...rules, step: 7}}), 'step:0')
  assert.equal(bad({booking: {...rules, notice: -1}}), 'notice:0')
  assert.equal(bad({booking: {...rules, max: 101}}), 'max:0')
  assert.equal(bad({treatments: [{id: 'a', name: '', minutes: 60, thb: 1}]}), 'treatments:0')
  assert.equal(bad({treatments: [{id: 'a', name: 'A', minutes: 0, thb: 1}]}), 'minutes:0')
  assert.equal(bad({treatments: [{id: 'a', name: 'A', minutes: 60, thb: 0}]}), 'thb:0')
  assert.equal(bad({desk: {whatsapp: '123'}}), 'whatsapp:0')
  // Only a place open to everyone can stand in the catalogue.
  assert.equal(parseHotelCard({strengths: [], places: [{...newPlace('spa', 'spa'), name: 'Спа', listed: true}]}).places[0].listed, undefined)
})
