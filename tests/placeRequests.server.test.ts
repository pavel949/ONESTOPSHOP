import {after, before, beforeEach, test} from 'node:test'
import assert from 'node:assert/strict'
import type {Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {registerHotelCard} from '../server/hotelCard'
import {registerPlaceRequests} from '../server/placeRequests'
import {newPlace} from '../src/domain/hotelCard'
import {addDays, localNow, type PlaceRequest} from '../src/domain/placeRequest'

const projectId = 'demo-place-requests'
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
const app = initializeApp({projectId}, 'place-requests'), db = getFirestore(app)
let server: Server, origin = ''
const user = async (req: express.Request) => req.get('x-user') ? {uid: req.get('x-user')!, email: req.get('x-user') + '@example.test'} : null
before(async () => {
  const web = express().use(express.json())
  web.set('trust proxy', true)
  const deps = {db: () => db, user, admin: async (u: {uid: string}) => u.uid === 'admin'}
  registerHotelCard(web, deps)
  registerPlaceRequests(web, {...deps, owner: async () => 'admin'})
  server = web.listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
const day = addDays(localNow('phuket').day, 3)
const rules = {from: '18:00', to: '22:00', step: 30, notice: 2, max: 8}
const card = {strengths: [], places: [
  {...newPlace('bar', 'restaurant'), name: 'Ресторан', nameEn: 'Restaurant', outsiders: true, listed: true, booking: rules, desk: {whatsapp: '+66812345678', lang: 'en', answers: true}},
  {...newPlace('spa', 'spa'), name: 'Спа', treatments: [{id: 'thai', name: 'Массаж', nameEn: 'Massage', minutes: 60, thb: 1000}]},
  {...newPlace('small', 'hall'), name: 'Малый зал', seats: {theatre: 40}}, {...newPlace('big', 'hall'), name: 'Большой зал', seats: {theatre: 120}},
  newPlace('pool', 'pool'),
].map(p => p.name ? p : {...p, name: 'Бассейн'})}
let calls = 0
const call = async (path: string, body?: unknown, who = '') => {
  const res = await fetch(origin + path, {method: body ? 'POST' : 'GET', headers: {'content-type': 'application/json', 'x-forwarded-for': '10.0.' + (++calls >> 8) + '.' + (calls & 255), ...(who ? {'x-user': who} : {})}, ...(body ? {body: JSON.stringify(body)} : {})})
  return {status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : null}
}
let phone = 0
const guest = () => ({name: 'Анна', phone: '+7900' + String(1000000 + ++phone), channel: 'whatsapp'})
const ask = {kind: 'table', date: day, time: '19:30', guests: 2, wishes: 'Стол у воды'}
const id = () => crypto.randomUUID()
const send = (patch: object = {}, who = '') => call('/api/places/requests', {venue: 'hotel:hotel:bar', ask, lang: 'ru', requestId: id(), ...(who ? {} : {guest: guest()}), ...patch}, who)
const only = async () => (await db.collection('enquiries').get()).docs[0]
const state = async () => (await only()).get('request') as PlaceRequest
const queue = async () => (await call('/api/admin/places/requests', undefined, 'admin')).body.requests
const step = async (type: string, extra: object = {}) => { const row = (await queue())[0] ?? {id: (await only()).id, request: await state()}; return call('/api/admin/places/requests/' + row.id, {type, revision: row.request.revision, ...extra}, 'admin') }
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, {method: 'DELETE'})
  await db.doc('properties/hotel').set({approvalStatus: 'approved', title: 'Отель', destinationId: 'phuket', area: 'Layan'})
  await db.doc('hotelCards/hotel').set({...card, listed: true, version: 1})
})
after(async () => { server.close(); await deleteApp(app) })

test('a guest without an account asks for a table and gets a private page', async () => {
  const sent = await send()
  assert.equal(sent.status, 200)
  assert.match(sent.body.link, /^\/r\/[\w-]{32}$/)
  const row = await only(), r = row.get('request') as PlaceRequest
  assert.deepEqual([row.get('status'), row.get('enquiryType'), row.get('propertyId'), row.get('checkInDate'), row.get('clientChannel')], ['new', 'experience_enquiry', 'hotel', day, 'whatsapp'])
  assert.deepEqual([r.state, r.place, r.hotel, r.venue, r.open], ['asked', 'Ресторан', 'Отель', 'hotel:hotel:bar', true])
  // One card in CRM, one clock for the answer, both named after the table.
  assert.equal((await db.doc('leadDesk/' + row.id).get()).get('kind'), 'table')
  assert.equal((await db.doc('crmOpportunities/' + row.id).get()).exists, true)
  const page = await call('/api' + sent.body.link.replace('/r/', '/places/link/'))
  assert.deepEqual([page.status, page.body.role, page.body.request.time, page.body.account, page.body.bank], [200, 'guest', '19:30', false, null])
  assert.doesNotMatch(JSON.stringify(page.body), /66812345678|untold|askedPlace/)
  assert.equal((await call('/api/places/link/' + 'x'.repeat(32))).status, 404)
})
test('the same request sent twice is one request with one link', async () => {
  const requestId = id(), contact = guest()
  const [a, b] = await Promise.all([send({requestId, guest: contact}), send({requestId, guest: contact})])
  assert.deepEqual([a.status, b.status, a.body.link === b.body.link], [200, 200, true])
  assert.equal((await db.collection('enquiries').get()).size, 1)
})
test('impossible requests are refused before anything is saved', async () => {
  const code = async (patch: object) => { const r = await send(patch); return [r.status, r.body?.code] }
  assert.deepEqual(await code({ask: {...ask, time: '15:00'}}), [400, 'hours'])
  assert.deepEqual(await code({ask: {...ask, guests: 9}}), [400, 'max'])
  assert.deepEqual(await code({ask: {...ask, date: addDays(day, -10)}}), [400, 'past'])
  assert.deepEqual(await code({ask: {...ask, kind: 'time'}}), [409, 'closed'])
  assert.deepEqual(await code({venue: 'hotel:hotel:pool'}), [409, 'closed'])
  assert.deepEqual(await code({venue: 'hotel:other:bar'}), [409, 'closed'])
  assert.deepEqual(await code({venue: 'hotel:hotel:spa', ask: {...ask, kind: 'time'}}), [400, 'treatment'])
  assert.deepEqual(await code({guest: {name: 'Анна', phone: '12', channel: 'whatsapp'}}), [400, 'contact'])
  await db.doc('properties/hotel').update({approvalStatus: 'pending'})
  assert.deepEqual(await code({}), [409, 'closed'])
  assert.equal((await db.collection('enquiries').get()).size, 0)
})
test('the team confirms, tells the guest, and the clock stops only then', async () => {
  const sent = await send()
  assert.equal((await call('/api/admin/places/requests')).status, 403)
  assert.equal((await call('/api/admin/places/requests', undefined, 'someone')).status, 403)
  const [row] = await queue()
  assert.deepEqual([row.name, row.channel, row.desk.whatsapp, row.guestLink, row.load.atTime], ['Анна', 'whatsapp', '+66812345678', sent.body.link, 0])
  assert.equal((await step('confirm')).status, 200)
  const lead = () => db.doc('leadDesk/' + row.id).get()
  assert.deepEqual([(await state()).state, (await state()).untold, (await only()).get('status'), (await only()).get('messages').length, (await lead()).get('state')], ['confirmed', true, 'scheduled', 1, 'open'])
  // A stale page cannot answer twice.
  assert.deepEqual((await call('/api/admin/places/requests/' + row.id, {type: 'full', revision: 1}, 'admin')).status, 409)
  assert.equal((await step('told')).status, 200)
  assert.deepEqual([(await state()).open, (await only()).get('messages').length, (await lead()).get('state')], [false, 2, 'answered'])
  assert.doesNotMatch(JSON.stringify((await only()).data()), new RegExp(sent.body.link.slice(3)))
  assert.deepEqual(await queue(), [])
  const list = (await call('/api/admin/places/requests?day=' + day, undefined, 'admin')).body
  assert.deepEqual(list.confirmed.map((x: any) => [x.name, x.request.time]), [['Анна', '19:30']])
  // The next request for the same hour already sees two confirmed guests.
  await send()
  assert.deepEqual((await queue())[0].load, {atTime: 2, sameDay: 2, events: 0})
})
test('the place answers through its own link and never learns who the guest is', async () => {
  const sent = await send()
  const asked = await step('place-asked')
  assert.match(asked.body.placeLink, /^\/r\//)
  assert.notEqual(asked.body.placeLink, sent.body.link)
  assert.equal((await step('place-asked')).body.placeLink, asked.body.placeLink)
  const link = '/api/places/link/' + asked.body.placeLink.slice(3)
  const page = await call(link)
  assert.deepEqual([page.body.role, page.body.request.wishes], ['place', 'Стол у воды'])
  assert.doesNotMatch(JSON.stringify(page.body), /Анна|\+7900|whatsapp|"lang"/)
  assert.equal((await call(link, {type: 'cancel', revision: 1})).status, 409)
  assert.equal((await call(link, {type: 'other', date: day, time: '20:30', revision: 1})).status, 200)
  // Opening the page counts as told only for the guest, and only from a browser.
  assert.equal((await call(link, {type: 'seen'})).status, 200)
  assert.equal((await state()).untold, true)
  assert.equal((await db.collection('users/admin/notifications').get()).size, 2)
  const mine = '/api/places/link/' + sent.body.link.slice(3)
  await call(mine)
  assert.equal((await state()).untold, true)
  await call(mine, {type: 'seen'})
  assert.deepEqual([(await state()).untold, (await db.doc('leadDesk/' + (await only()).id).get()).get('state')], [false, 'answered'])
  assert.equal((await call(mine, {type: 'accept', revision: 2})).status, 200)
  assert.deepEqual([(await state()).state, (await state()).time, (await only()).get('status'), (await state()).tellPlace], ['confirmed', '20:30', 'scheduled', true])
  assert.equal((await call(mine, {type: 'cancel', revision: 3})).status, 200)
  assert.deepEqual([(await only()).get('status'), (await queue()).length], ['closed', 1])
  await step('place-told')
  assert.deepEqual(await queue(), [])
})
test('a question is answered in words, the guest reads it on the page and in the thread', async () => {
  const sent = await send(), mine = '/api/places/link/' + sent.body.link.slice(3)
  assert.equal((await call(mine, {type: 'question', text: 'Есть меню для детей?', revision: 1})).status, 200)
  assert.equal((await queue())[0].request.question, 'Есть меню для детей?')
  assert.deepEqual([(await step('reply', {text: ' '})).status, (await step('reply', {text: 'x'.repeat(1001)})).body.code], [400, 'reply'])
  assert.equal((await step('reply', {text: 'Да, меню есть.'})).status, 200)
  const page = (await call(mine)).body.request
  assert.deepEqual([page.question, page.reply], ['', {question: 'Есть меню для детей?', text: 'Да, меню есть.'}])
  assert.deepEqual((await only()).get('messages').slice(-2).map((m: any) => [m.senderRole, m.text]), [['client', 'Есть меню для детей?'], ['admin', 'Да, меню есть.']])
})
test('a day that has passed is closed in one step without messages', async () => {
  await send()
  const row = await only()
  await row.ref.update({'request.date': addDays(day, -10), 'request.days': [addDays(day, -10)]})
  assert.deepEqual([(await step('confirm')).status, (await step('other', {date: day, time: '20:00'})).body.code], [409, 'past'])
  assert.equal((await step('full')).status, 200)
  const r = await state()
  assert.deepEqual([r.state, r.untold, r.tellPlace, r.open, (await only()).get('messages').length], ['declined', false, false, false, 1])
  assert.deepEqual(await queue(), [])
})
test('an event: the fitting hall, an offer, consent, bank details, payment', async () => {
  await db.doc('platformRegistries/bankWire').set({payload: {beneficiary: 'myUNO', bankName: 'Bank', accountNumber: '1234567890', swift: 'BKKBTHBK', currency: 'THB'}})
  const until = addDays(day, 2), sent = await send({venue: 'hotel:hotel:small', ask: {kind: 'event', date: day, until, guests: 80, wishes: '', event: {type: 'conference', seating: 'theatre', needs: ['coffee'], rooms: 10}}})
  assert.equal(sent.status, 200)
  const [row] = await queue()
  assert.deepEqual([row.request.venue, row.request.place, row.request.days.length, row.capacity], ['hotel:hotel:big', 'Большой зал', 3, 120])
  assert.equal((await step('confirm')).status, 409)
  const offer = {lines: [{title: 'Зал', details: '', thb: 90000}], prepayPct: 50, holdUntil: addDays(day, -1) + 'T18:00', payee: 'myuno', cancellation: 'Возврат за 7 дней'}
  assert.deepEqual((await step('offer', {offer: {...offer, cancellation: ''}})).body, {code: 'cancellation'})
  assert.equal((await step('offer', {offer})).status, 200)
  const mine = '/api/places/link/' + sent.body.link.slice(3)
  assert.equal((await call(mine)).body.bank, null)
  assert.equal((await call(mine, {type: 'question', text: 'Можно вегетарианское меню?', revision: 2})).status, 200)
  assert.equal((await state()).question, 'Можно вегетарианское меню?')
  assert.equal((await call(mine, {type: 'agree', revision: 2})).status, 200)
  const pay = await call(mine)
  assert.deepEqual([pay.body.request.state, pay.body.expired], ['accepted', false])
  assert.equal(pay.body.bank?.accountNumber ?? null, (await import('../server/manualPayment').then(m => m.loadBankWire(db)))?.accountNumber ?? null)
  // Another group asks for the same days and the team sees that the hall is held.
  await send({venue: 'hotel:hotel:big', ask: {kind: 'event', date: until, until, guests: 100, event: {type: 'party', seating: 'theatre', needs: [], rooms: 0}}})
  assert.deepEqual((await queue()).map((x: any) => x.load.events), [0, 1])
  assert.equal((await step('paid')).status, 200)
  assert.deepEqual([(await call(mine)).body.request.state, (await call(mine)).body.bank], ['confirmed', null])
})
test('an account is told at once, opens its own page, and a supplier answers on the same page', async () => {
  await db.doc('users/guest/private/profile').set({name: 'Мария', phone: '+66800000000'})
  await db.doc('partnerAccounts/p1').set({status: 'approved'})
  await db.doc('catalogOfferings/cafe').set({approvalStatus: 'approved', verticalId: 'restaurants', title: 'Cafe', titleRu: 'Кафе', destinationId: 'phuket', area: 'Kata', capacity: 6, ownerId: 'supplier', partnerId: 'p1', image: '/demo/c10.webp'})
  assert.equal((await send({venue: 'catalog:cafe', ask: {...ask, guests: 7}}, 'guest')).body.code, 'max')
  const sent = await send({venue: 'catalog:cafe'}, 'guest'), row = await only()
  assert.deepEqual([row.get('clientName'), row.get('userId'), row.get('targetOwnerId'), row.get('serviceId')], ['Мария', 'guest', 'supplier', 'cafe'])
  const link = (who: string) => call(`/api/places/requests/${row.id}/link`, {}, who)
  assert.equal((await link('guest')).body.link, sent.body.link)
  assert.equal((await link('stranger')).status, 404)
  assert.equal((await link('')).status, 401)
  const place = (await link('supplier')).body.link
  assert.equal((await call('/api/places/link/' + place.slice(3), {type: 'confirm', revision: 1})).status, 200)
  assert.deepEqual([(await state()).untold, (await only()).get('messages').at(-1).text.startsWith('Стол подтверждён: Кафе.')], [false, true])
  // With its own table schedule the restaurant is booked there.
  await db.doc('slotConfigs/catalogOfferings_cafe').set({ownerId: 'supplier', resources: [{id: 't1'}]})
  assert.deepEqual((await send({venue: 'catalog:cafe'})).body, {code: 'schedule'})
  await db.doc('partnerAccounts/p1').update({status: 'suspended'})
  assert.deepEqual((await send({venue: 'catalog:cafe'})).body, {code: 'closed'})
})
test('restaurants of the guide take requests until they are hidden', async () => {
  assert.equal((await send({venue: 'guide:dining-catch-beach-club'})).status, 200)
  assert.equal((await state()).place.length > 0, true)
  await db.doc('offerEdits/site_dining-catch-beach-club').set({hidden: true})
  assert.deepEqual((await send({venue: 'guide:dining-catch-beach-club'})).body, {code: 'closed'})
})
test('the catalogue lists only open places, without private contacts', async () => {
  const places = async () => (await call('/api/places?dest=phuket')).body.places
  assert.deepEqual((await places()).map((x: any) => [x.venue, x.hotel, x.place.desk]), [['hotel:hotel:bar', 'Отель', undefined]])
  assert.doesNotMatch(JSON.stringify((await call('/api/hotels/hotel/card')).body), /66812345678/)
  assert.match(JSON.stringify((await call('/api/admin/hotels/hotel/card', undefined, 'admin')).body), /66812345678/)
  await db.doc('properties/hotel').update({approvalStatus: 'pending'})
  assert.deepEqual(await places(), [])
})
