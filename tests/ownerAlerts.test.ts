import {test, before, after, beforeEach} from 'node:test'
import assert from 'node:assert/strict'
import type {Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {initializeApp, deleteApp} from 'firebase-admin/app'
import {FieldValue, getFirestore} from 'firebase-admin/firestore'
import {acceptAlert, morningReview, queueAlert, registerOwnerAlerts, sosNext, sources, startOwnerAlerts, tickAlerts} from '../server/ownerAlerts'
import {registerLeadDesk, webhookSecret} from '../server/leadDesk'

const projectId = 'demo-owner-alerts'
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
const env = {...process.env}
Object.assign(process.env, {RESORT_TELEGRAM_TOKEN: 'fixture', RESORT_TELEGRAM_CHAT: '-100', APP_URL: 'https://example.test', BREVO_API_KEY: 'fixture', RESORT_MAIL_FROM: 'desk@example.test'})
const app = initializeApp({projectId}, 'owner-alerts')
const db = getFirestore(app)
const MIN = 60000, OWNER = 'boss', owner = async () => OWNER
const real = globalThis.fetch
const sent: {channel: 'telegram' | 'email'; method: string; body: any}[] = []
let telegramUp = true, server: Server, origin = ''

before(async () => {
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url)
    if (u.startsWith('https://api.telegram.org/')) {
      sent.push({channel: 'telegram', method: u.split('/').pop()!, body: JSON.parse(init.body)})
      return new Response(JSON.stringify({ok: telegramUp, result: {}}), {status: telegramUp ? 200 : 500})
    }
    if (u.startsWith('https://api.brevo.com/')) { sent.push({channel: 'email', method: 'email', body: JSON.parse(init.body)}); return new Response('{}') }
    return real(url, init)
  }) as typeof fetch
  await db.doc('opsSettings/telegram').set({chat: '-100'})
  const web = express()
  web.use(express.json())
  const user = async (req: express.Request) => req.get('x-user') ? {uid: req.get('x-user')!} : null
  registerLeadDesk(web, {db: () => db, user, admin: async () => false, owner})
  registerOwnerAlerts(web, {db: () => db, user, owner})
  server = web.listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
beforeEach(() => { sent.length = 0; telegramUp = true })
after(async () => {
  globalThis.fetch = real
  process.env = env
  await new Promise(done => server.close(done))
  await deleteApp(app)
})
const messages = () => sent.filter(s => s.method === 'sendMessage')
const sos = (id: string) => db.doc('emergencyRequests/' + id).set({id, status: 'new', urgency: 'critical', category: 'medical', clientName: 'Private Person', contactPhone: '+66812345678', locationText: 'Secret street', description: 'secret text', destinationId: 'phuket', userId: 'g1', createdAt: FieldValue.serverTimestamp()})

test('an event is announced once on every channel and opens its own record', async () => {
  const alert = {kind: 'booking' as const, ref: 'bk1', desk: 'owner', destinationId: 'phuket', detail: 'Villa · USD 100.00'}
  const results = await Promise.all([1, 2, 3].map(() => queueAlert(db, owner, alert)))
  assert.equal(results.filter(Boolean).length, 1)
  assert.equal(messages().length, 1)
  assert.equal(sent.filter(s => s.channel === 'email').length, 1)
  const url = new URL(messages()[0].body.reply_markup.inline_keyboard[0].at(-1).url)
  assert.deepEqual(['tab', 'role', 'dest', 'desk', 'thread'].map(k => url.searchParams.get(k)), ['consoles', 'admin', 'phuket', 'owner', 'bk1'])
  const bell = (await db.collection(`users/${OWNER}/notifications`).where('referenceId', '==', 'bk1').get()).docs
  assert.equal(bell.length, 1)
  assert.equal(bell[0].get('desk'), 'owner')
})

test('an SOS repeats at night until it is accepted, then stays quiet', async () => {
  const night = Date.parse('2030-01-10T03:00:00+07:00')
  await sos('s1')
  await queueAlert(db, owner, {kind: 'sos', ref: 's1', desk: 'dispatch', destinationId: 'phuket', detail: 'критично'}, night)
  assert.equal(messages().length, 1)
  await tickAlerts(db, owner, night + 4 * MIN)
  assert.equal(messages().length, 1)
  await Promise.all([tickAlerts(db, owner, night + 5 * MIN), tickAlerts(db, owner, night + 5 * MIN)])
  assert.equal(messages().length, 2)
  assert.doesNotMatch(JSON.stringify(sent), /Private|812345678|Secret|secret/)
  const data = messages()[0].body.reply_markup.inline_keyboard[0][0].callback_data as string
  const press = (chat: number) => fetch(origin + '/api/telegram/lead', {method: 'POST', headers: {'content-type': 'application/json', 'x-telegram-bot-api-secret-token': webhookSecret(process.env.RESORT_TELEGRAM_TOKEN!)},
    body: JSON.stringify({callback_query: {id: '1', data, from: {id: 5, first_name: 'Op'}, message: {message_id: 1, chat: {id: chat}, text: 'x'}}})})
  await press(-999)
  assert.equal((await db.doc('ownerAlerts/' + data.slice(4)).get()).get('state'), 'pending', 'another chat cannot silence it')
  await press(-100)
  assert.equal((await db.doc('ownerAlerts/' + data.slice(4)).get()).get('state'), 'accepted')
  assert.equal((await db.doc('emergencyRequests/s1').get()).get('status'), 'new', 'the guest is not told that help left')
  sent.length = 0
  await tickAlerts(db, owner, night + 20 * MIN)
  assert.equal(messages().length, 0)
})

test('dispatching in the console also stops the SOS reminders', async () => {
  const now = Date.now()
  await sos('s2')
  await queueAlert(db, owner, {kind: 'sos', ref: 's2', desk: 'dispatch'}, now)
  await db.doc('emergencyRequests/s2').update({status: 'dispatched'})
  sent.length = 0
  await tickAlerts(db, owner, now + 6 * MIN)
  assert.equal(messages().length, 0)
  assert.equal(await acceptAlert(db, 'missing', 'x'), false)
})

test('reminder pace: five minutes for an hour, then half an hour, for one day', () => {
  assert.equal(sosNext(0, 1, 0), 5 * MIN)
  assert.equal(sosNext(0, 12, 60 * MIN), 90 * MIN)
  assert.equal(sosNext(0, 60, 24 * 60 * MIN), null)
})

test('a failed channel is retried without repeating the one that worked', async () => {
  telegramUp = false
  const now = Date.now()
  await queueAlert(db, owner, {kind: 'paid', ref: 'chk1', desk: 'finance'}, now)
  assert.equal(sent.filter(s => s.channel === 'email').length, 1)
  telegramUp = true
  await tickAlerts(db, owner, now + 3 * MIN)
  assert.equal(messages().length, 2)
  assert.equal(sent.filter(s => s.channel === 'email' && /оплата/.test(s.body.subject)).length, 1)
})

test('a supplier who misses the promised reply is reported once, in opening hours, and only while the guest waits', async () => {
  const created = Date.parse('2031-02-03T12:00:00+07:00'), due = created + 4 * 60 * MIN
  const late = async (path: string, id: string, row: object) => {
    await db.doc(`${path}/${id}`).set(row)
    const made = await sources(db)[path === 'bookings' ? 'booking' : 'direct'].alert(id, (await db.doc(`${path}/${id}`).get()).data()!, OWNER, db)
    for (const a of [made ?? []].flat().filter(a => a.kind === 'late')) await queueAlert(db, owner, a, created)
    return [made ?? []].flat().map(a => a.kind)
  }
  const partner = {userId: 'g', stayOwnerId: 'sup', stayTitle: 'Villa', status: 'pending', calendarOwnership: 'partner_external', partnerConfirmationSlaHours: 4, createdAt: new Date(created)}
  assert.deepEqual(await late('bookings', 'late-wait', partner), ['booking', 'late'])
  assert.deepEqual(await late('bookings', 'late-done', partner), ['booking', 'late'])
  assert.deepEqual(await late('bookings', 'late-night', {...partner, createdAt: new Date('2031-02-03T20:00:00+07:00')}), ['booking', 'late'])
  assert.deepEqual(await late('bookings', 'late-own', {...partner, calendarOwnership: 'platform'}), ['booking'], 'our own calendar needs no supplier')
  assert.deepEqual(await late('directOrders', 'late-direct', {buyerId: 'g', title: 'Boat', amountUsd: 7, status: 'requested', createdAt: new Date(created).toISOString()}), ['direct', 'late'])
  await db.doc('bookings/late-done').update({calendarDecision: 'available'})
  const refs = () => messages().map(m => String(m.body.text).split(' · ').at(-1)).sort()
  await tickAlerts(db, owner, due - MIN)
  assert.deepEqual(refs().filter(r => r.startsWith('late-')), [], 'nothing before the deadline')
  await tickAlerts(db, owner, due)
  await tickAlerts(db, owner, due + 5 * MIN)
  assert.deepEqual(refs().filter(r => r.startsWith('late-')), ['late-direct', 'late-wait'])
  await tickAlerts(db, owner, Date.parse('2031-02-04T03:00:00+07:00'))
  assert.equal(refs().includes('late-night'), false, 'no message at night')
  await tickAlerts(db, owner, Date.parse('2031-02-04T09:00:00+07:00'))
  assert.equal(refs().filter(r => r === 'late-night').length, 1)
  assert.equal((await db.collection('ownerAlerts').where('ref', '==', 'late-done').get()).docs[0].get('state'), 'closed')
  // The listener test below reads every recent row.
  await Promise.all(['late-wait', 'late-done', 'late-night', 'late-own'].map(id => db.doc('bookings/' + id).delete()).concat(db.doc('directOrders/late-direct').delete()))
})

test('the morning summary waits for opening time and comes once a day', async () => {
  const day = (time: string) => Date.parse(`2031-02-03T${time}:00+07:00`)
  assert.equal(await morningReview(db, owner, day('10:00')), false, 'nothing waiting, nothing sent')
  await db.doc('stays/p1').set({approvalStatus: 'pending'})
  await db.doc('partnerAccounts/p2').set({status: 'pending'})
  assert.equal(await morningReview(db, owner, day('08:00')), false)
  assert.equal(await morningReview(db, owner, day('09:30')), true)
  assert.equal(await morningReview(db, owner, day('12:00')), false)
  assert.match(messages().at(-1)!.body.text, /Объявления: 1 · Партнёры: 1/)
})

test('listeners cover each kind of event, skip old records and the owner\'s own actions', async () => {
  const at = {createdAt: FieldValue.serverTimestamp()}
  await db.doc('bookings/old').set({userId: 'g', stayOwnerId: 'sup', createdAt: new Date(Date.now() - 3 * 86400000)})
  const stop = await startOwnerAlerts(db, owner)
  try {
    await sos('live')
    await db.doc('bookings/live').set({userId: 'g', stayOwnerId: 'sup', stayTitle: 'Villa', totalAmount: 10, ...at})
    await db.doc('bookings/mine').set({userId: OWNER, stayOwnerId: 'sup', ...at})
    await db.doc('bookings/linked').set({userId: 'g', stayOwnerId: 'sup', directOrderId: 'd1', ...at})
    await db.doc('serviceTickets/live').set({userId: 'g', providerName: 'Taxi', price: 5, ...at})
    await db.doc('investmentInquiries/live').set({userId: 'g', propertyTitle: 'Condo', status: 'new', ...at})
    await db.doc('investmentInquiries/ownbuy').set({userId: OWNER, propertyTitle: 'Own', status: 'new', ...at})
    await db.doc('directOrders/live').set({buyerId: 'g', title: 'Boat', amountUsd: 7, createdAt: new Date().toISOString()})
    await db.doc('invoices/i1').set({paymentReference: 'chk_live', destinationId: 'phuket'})
    await db.doc('paymentSessions/chk_live').set({status: 'pending', netAmountUsd: 12})
    await db.doc('paymentSessions/chk_live').update({status: 'paid', paidAt: FieldValue.serverTimestamp()})
    await db.doc('auditLog/bank1').set({by: OWNER})
    await db.doc('paymentSessions/chk_self').set({status: 'paid', confirmationId: 'bank1', paidAt: FieldValue.serverTimestamp()})
    await db.doc('resolutionCases/live').set({stage: 'review', assigned: '', creator: 'g', updated: Date.now(), version: 0})
    const refs = () => messages().map(m => String(m.body.text).split(' · ').at(-1)).sort()
    const expected = ['chk_live', 'live', 'live', 'live', 'live', 'live', 'live']
    for (let i = 0; i < 40 && refs().length < expected.length; i++) await new Promise(r => setTimeout(r, 200))
    await new Promise(r => setTimeout(r, 500))
    assert.deepEqual(refs(), expected)
    // Both wait for an answer; only the one from somebody else rings.
    for (const id of ['live', 'ownbuy']) assert.equal((await db.doc('leadDesk/' + id).get()).get('kind'), 'purchase', id)
  } finally { stop() }
})

test('only the platform owner can send a test alert', async () => {
  const run = (uid?: string) => fetch(origin + '/api/admin/owner-alerts/test', {method: 'POST', headers: uid ? {'x-user': uid} : {}})
  assert.equal((await run()).status, 401)
  assert.equal((await run('staff')).status, 403)
  assert.deepEqual(await (await run(OWNER)).json(), {telegram: true, email: true, bell: true})
})
