import {test, before, after} from 'node:test'
import assert from 'node:assert/strict'
import type {Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {initializeApp, deleteApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {createGuestLimiter, guestIdentity, registerGuestRequests} from '../server/guestRequest'
import {markAnswered, reconcilePurchases, registerLeadDesk, syncPurchase, takeLead, telegramNotice, tickLeads, webhookSecret} from '../server/leadDesk'
import {initLedger} from '../server/ledger'
import {intake, registerIncoming} from '../server/resortInbox'
import {resortStep} from '../server/resortFlow'

const projectId = 'demo-lead-desk'
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
const env = {...process.env}
Object.assign(process.env, {LEDGER_PROJECT_ID: projectId, RESORT_TELEGRAM_TOKEN: 'fixture', RESORT_TELEGRAM_CHAT: '-100', APP_URL: 'https://example.test'})
delete process.env.BREVO_API_KEY
const app = initializeApp({projectId}, 'lead-desk')
const db = getFirestore(app)
const MIN = 60000
const noon = Date.parse('2030-01-10T12:00:00+07:00')
let server: Server, origin = ''
const real = globalThis.fetch
const telegram: {method: string; body: any}[] = []

before(async () => {
  globalThis.fetch = (async (url: any, init: any) => {
    if (!String(url).startsWith('https://api.telegram.org/')) return real(url, init)
    telegram.push({method: String(url).split('/').pop()!, body: JSON.parse(init.body)})
    return new Response('{"ok":true,"result":{"message_id":7}}')
  }) as typeof fetch
  assert(initLedger())
  const web = express()
  web.use(express.json())
  registerGuestRequests(web)
  registerLeadDesk(web, {db: () => db, user: async req => req.get('x-user') ? {uid: req.get('x-user')!, email: 'staff@example.test'} : null,
    admin: async user => user.uid === 'staff', owner: async () => 'staff'})
  server = web.listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
after(async () => {
  globalThis.fetch = real
  process.env = env
  await new Promise(done => server.close(done))
  await deleteApp(app)
})

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(origin + path, {method: 'POST', headers: {'content-type': 'application/json', ...headers}, body: JSON.stringify(body)})
async function seed(id: string, createdAt: number, extra = {}) {
  const row = {id, userId: 'guest1', destinationId: 'phuket', enquiryType: 'service_enquiry', status: 'new', clientName: 'Private Person', clientPhone: '+66812345678', message: 'secret text', messages: [{senderRole: 'client', text: 'secret text'}], ...extra}
  await db.runTransaction(async tx => { await intake(db, tx, id, row, 'staff'); tx.create(db.doc('enquiries/' + id), row) })
  await db.doc('leadDesk/' + id).update({createdAt, nextAt: createdAt + MIN})
}
const lead = async (id: string) => (await db.doc('leadDesk/' + id).get()).data()!

test('reminders go out once, stop when taken and the first answer fixes the measured time', async () => {
  await seed('late', noon)
  const owner = async () => 'staff'
  assert.equal(await tickLeads(db, owner, noon + 5 * MIN), 0)
  telegram.length = 0
  const sent = await Promise.all([1, 2, 3].map(() => tickLeads(db, owner, noon + 15 * MIN)))
  assert.equal(sent.reduce((a, b) => a + b), 1, 'parallel instances send one reminder')
  assert.equal(telegram.length, 1)
  assert.doesNotMatch(JSON.stringify(telegram), /Private Person|812345678|secret/)
  const taken = await Promise.all([takeLead(db, 'late', {name: 'A'}, noon + 20 * MIN), takeLead(db, 'late', {name: 'B'}, noon + 20 * MIN)])
  assert.equal(taken.filter(r => r.ok).length, 1)
  assert.equal(await tickLeads(db, owner, noon + 40 * MIN), 0)
  assert.equal(await tickLeads(db, owner, noon + 50 * MIN), 1)
  assert.equal(await markAnswered(db, 'late', 'A', noon + 55 * MIN), true)
  assert.equal(await markAnswered(db, 'late', 'B', noon + 90 * MIN), false)
  assert.equal((await lead('late')).answeredAt, noon + 55 * MIN)
  assert.equal((await lead('late')).nextAt, undefined)
})

test('a reply saved while the server slept counts, a closed request is not chased', async () => {
  await seed('replied', noon, {messages: [{senderRole: 'client', text: 'a'}, {senderRole: 'admin', text: 'b'}]})
  await seed('shut', noon)
  await db.doc('enquiries/shut').update({status: 'closed'})
  assert.equal(await tickLeads(db, async () => 'staff', noon + 60 * MIN), 0)
  assert.equal((await lead('replied')).state, 'answered')
  assert.equal((await lead('shut')).state, 'closed')
})

test('Telegram buttons work only from the operators group with the secret, and move the CRM card', async () => {
  await db.doc('admins/helper').set({uid: 'helper', active: true})
  await db.doc('opsSettings/leadDesk').delete()
  const value = {takeMinutes: 15, replyMinutes: 30, open: '09:00', close: '21:00', emails: ['desk@example.test'], operators: [{telegramId: '555', name: 'Helper', uid: 'helper'}]}
  assert.equal((await post('/api/admin/lead-desk/settings', {revision: 0, value})).status, 403)
  assert.equal((await post('/api/admin/lead-desk/settings', {revision: 0, value}, {'x-user': 'other'})).status, 403)
  assert.equal((await post('/api/admin/lead-desk/settings', {revision: 0, value: {...value, emails: []}}, {'x-user': 'staff'})).status, 400)
  assert.equal((await post('/api/admin/lead-desk/settings', {revision: 0, value}, {'x-user': 'staff'})).status, 200)
  assert.equal((await post('/api/admin/lead-desk/settings', {revision: 0, value}, {'x-user': 'staff'})).status, 409)
  assert.equal((await db.doc('opsSettings/leadDesk/history/1').get()).get('by'), 'staff')

  await seed('tap', Date.now())
  const before: any = await telegramNotice(db, 'tap', true)
  assert.doesNotMatch(JSON.stringify(before), /callback_data/, 'no dead buttons before the webhook is connected')
  assert.equal((await post('/api/admin/lead-desk/telegram', {}, {'x-user': 'staff'})).status, 200)
  assert.equal(telegram.at(-1)!.method, 'setWebhook')
  assert.equal(telegram.at(-1)!.body.secret_token, webhookSecret('fixture'))
  const notice: any = await telegramNotice(db, 'tap', true)
  const data = notice.reply_markup.inline_keyboard[0][0].callback_data
  assert(data.length <= 64)
  assert.doesNotMatch(JSON.stringify(notice), /Private Person|812345678|secret/)
  const update = (chat: number) => ({callback_query: {id: 'q', data, from: {id: 555, first_name: 'X'}, message: {message_id: 7, chat: {id: chat}}}})
  const secret = {'x-telegram-bot-api-secret-token': webhookSecret('fixture')}
  assert.equal((await post('/api/telegram/lead', update(-100))).status, 403)
  await post('/api/telegram/lead', update(-999), secret)
  assert.equal((await lead('tap')).state, 'open')
  assert.equal((await post('/api/telegram/lead', update(-100), secret)).status, 200)
  assert.equal((await lead('tap')).takenBy, 'Helper')
  const deal = await db.doc('crmOpportunities/tap').get()
  assert.equal(deal.get('assigned'), 'helper')
  assert.equal(deal.get('event'), 'lead_taken')
  const desk = await (await fetch(origin + '/api/admin/lead-desk', {headers: {'x-user': 'staff'}})).json()
  assert.equal(desk.settings.operators[0].uid, 'helper')
  assert(desk.waiting.some((l: any) => l.id === 'tap'))
})

test('a request to buy waits in the same queue, follows its deal and never carries contact details', async () => {
  const at = Date.now()
  const buy = async (id: string, createdAt = at, stage = 'inquiry') => {
    const person = {userId: 'buyer', clientName: 'Private Person', clientPhone: '+66812345678', notes: 'secret text'}
    await db.doc('investmentInquiries/' + id).set({id, ...person, destinationId: 'phuket', propertyTitle: 'Villa Rawai', customBudget: 890000, status: 'new', createdAt: new Date(createdAt)})
    await db.doc('deals/deal_' + id).set({id: 'deal_' + id, inquiryId: id, stage, ...person})
  }
  await buy('pinq_a')
  await Promise.all([1, 2, 3].map(() => syncPurchase(db, 'pinq_a', at)))
  const open = await lead('pinq_a')
  assert.deepEqual([open.kind, open.state, open.title, open.amountUsd, open.source], ['purchase', 'open', 'Villa Rawai', 890000, 'investmentInquiries'])
  assert.doesNotMatch(JSON.stringify(open), /Private Person|812345678|secret/)
  const desk = async () => (await fetch(origin + '/api/admin/lead-desk', {headers: {'x-user': 'staff'}})).json() as Promise<any>
  assert((await desk()).waiting.some((l: any) => l.id === 'pinq_a'))

  assert.equal((await takeLead(db, 'pinq_a', {name: 'Desk'}, at + MIN)).ok, true)
  assert.equal((await db.doc('investmentInquiries/pinq_a').get()).get('status'), 'in_review', 'the buyer sees that the request is being handled')
  assert.equal((await lead('pinq_a')).state, 'taken')
  await tickLeads(db, async () => 'staff', at + 2 * MIN)
  assert.equal((await lead('pinq_a')).state, 'taken', 'a purchase has no CRM thread and is not closed for that')
  await db.doc('deals/deal_pinq_a').update({stage: 'viewing'})
  await reconcilePurchases(db, at + 3 * MIN)
  assert.equal((await lead('pinq_a')).state, 'answered')

  await buy('pinq_old', at - 3 * 86400000)
  await buy('pinq_done', at, 'reserved')
  await buy('pinq_ancient', at - 60 * 86400000)
  await reconcilePurchases(db, at)
  assert.equal((await lead('pinq_old')).state, 'open')
  assert.equal((await lead('pinq_old')).nextAt, undefined, 'an old request joins without overdue reminders')
  for (const id of ['pinq_done', 'pinq_ancient']) assert.equal((await db.doc('leadDesk/' + id).get()).exists, false, id)
  await db.doc('deals/deal_pinq_old').update({stage: 'lost'})
  assert(!(await desk()).waiting.some((l: any) => l.id === 'pinq_old'))
})

const guest = {name: 'Анна', phone: '+7 916 123-45-67', channel: 'telegram', website: ''}
const request = {guest, title: 'Трансфер', message: 'HKT → Bangtao, 2 чел.', requestId: 'a'.repeat(20),
  review: {outbound: {zone: 0, van: false, people: 2, seats: 0, time: '10:30', returning: false, date: '2032-06-20'}, quote: null}}

test('a guest transfer request reaches CRM once and refuses a stale fare, a bot and a bad phone', async () => {
  const results = await Promise.all([post('/api/guest/transfer', request), post('/api/guest/transfer', request)])
  assert.deepEqual(results.map(r => r.status), [200, 200])
  const uid = guestIdentity(guest)!.uid
  const rows = await db.collection('enquiries').where('userId', '==', uid).get()
  assert.equal(rows.size, 1)
  assert.match(rows.docs[0].get('message'), /Telegram \+79161234567/)
  assert.equal((await db.doc('crmOpportunities/' + rows.docs[0].id).get()).exists, true)
  assert.equal((await db.doc('crmClients/u_' + uid).get()).get('phone'), '+79161234567')
  assert.equal((await lead(rows.docs[0].id)).kind, 'service')
  const other = (patch: object) => post('/api/guest/transfer', {...request, requestId: 'b'.repeat(20), ...patch})
  assert.equal((await other({guest: {...guest, website: 'x'}})).status, 400)
  assert.equal((await other({guest: {...guest, phone: '123'}})).status, 400)
  assert.equal((await other({review: {...request.review, quote: {night: false, price: {base: 1, min: 1, max: 1}}}})).status, 409)
  assert.equal((await db.collection('enquiries').where('userId', '==', uid).get()).size, 1)
})

test('the guest limiter is per phone and per address and resets', () => {
  const allow = createGuestLimiter(3, 2, 1000)
  assert.deepEqual([allow('ip', 'a', 0), allow('ip', 'a', 1), allow('ip', 'a', 2)], [true, true, false])
  assert.equal(allow('ip', 'b', 3), false)
  assert.equal(allow('ip2', 'b', 4), true)
  assert.equal(allow('ip', 'a', 2000), true)
})

test('staff may record a decision only for a guest without an account and only with a note', async () => {
  const make = async (id: string, userId: string) => {
    const row = {id, userId, destinationId: 'phuket', enquiryType: 'booking_inquiry', propertyId: 'layantara-villa-resort', status: 'new', clientName: 'Demo', messages: []}
    await db.runTransaction(async tx => { await intake(db, tx, id, row, 'staff'); tx.create(db.doc('enquiries/' + id), row) })
    await db.doc('layantaraQuotes/' + id).create({units: 'V1', state: 'requested', from: '2032-02-01', until: '2032-02-03', rev: 0})
  }
  const guestCase = 'enq_' + 'c'.repeat(40), memberCase = 'enq_' + 'd'.repeat(40)
  await make(guestCase, guestIdentity(guest)!.uid)
  await make(memberCase, 'member')
  const step = (id: string, note?: string) => resortStep(db, 'staff', true, {id, step: 'withdraw', revision: 0, note})
  await assert.rejects(step(guestCase))
  await assert.rejects(step(memberCase, 'called'))
  await step(guestCase, 'WhatsApp 10:15')
  const row = await db.doc('enquiries/' + guestCase).get()
  assert.equal(row.get('status'), 'closed')
  assert.match(row.get('messages').at(-1).text, /WhatsApp 10:15/)
  assert.equal(row.get('messages').at(-1).senderRole, 'admin')
})

const ask = (enquiry: object, patch: object = {}) => post('/api/guest/enquiry', {guest: {...guest, phone: '+7 916 000-11-22'}, requestId: 'c'.repeat(20),
  enquiry: {destinationId: 'phuket', enquiryType: 'service_enquiry', subjectTitle: 'Уборка', message: 'Нужна уборка', ...enquiry}, ...patch})
const saved = async () => (await db.collection('enquiries').where('userId', '==', guestIdentity({...guest, phone: '+79160001122'})!.uid).get()).docs

test('a visitor request goes to the listing supplier, never to a recipient named by the browser', async () => {
  await db.doc('partnerAccounts/open').set({status: 'approved'})
  await db.doc('partnerAccounts/shut').set({status: 'suspended'})
  const listing = {approvalStatus: 'approved', destinationId: 'phuket', ownerId: 'supplier', partnerId: 'open'}
  await db.doc('serviceProviders/clean').set(listing)
  await db.doc('serviceProviders/draft').set({...listing, approvalStatus: 'pending'})
  await db.doc('serviceProviders/far').set({...listing, destinationId: 'bali'})
  await db.doc('serviceProviders/blocked').set({...listing, partnerId: 'shut'})
  for (const serviceId of ['draft', 'far', 'blocked']) assert.equal((await ask({serviceId})).status, 409, serviceId)
  assert.equal((await saved()).length, 0)

  const forged = {serviceId: 'clean', targetOwnerId: 'attacker', partnerId: 'shut', status: 'closed', adminReply: 'x', userId: 'staff', relatedBookingId: 'someone'}
  const replies = await Promise.all([ask(forged, {email: 'a@example.test'}), ask(forged, {email: 'a@example.test'})])
  assert.deepEqual(replies.map(r => r.status), [200, 200])
  const rows = await saved()
  assert.equal(rows.length, 1)
  const row = rows[0].data()
  assert.deepEqual([row.targetOwnerId, row.partnerId, row.status, row.adminReply, row.relatedBookingId, row.clientEmail], ['supplier', 'open', 'new', undefined, undefined, 'a@example.test'])
  assert.match(row.message, /Telegram \+79160001122\nНужна уборка/)
  assert.equal((await db.doc('crmOpportunities/' + rows[0].id).get()).exists, true)
})

test('property questions stay with the team and a help request alerts it without a sales deal', async () => {
  await db.doc('properties/villa').set({approvalStatus: 'approved', destinationId: 'phuket', ownerId: 'landlord'})
  assert.equal((await ask({enquiryType: 'property_question', propertyId: 'villa'}, {requestId: 'd'.repeat(20)})).status, 200)
  assert.equal((await ask({enquiryType: 'life_situation', situationCategory: 'health_safety', urgency: 'urgent'}, {requestId: 'e'.repeat(20)})).status, 200)
  const rows = await saved()
  const property = rows.find(r => r.get('enquiryType') === 'property_question')!, help = rows.find(r => r.get('enquiryType') === 'life_situation')!
  assert.equal(property.get('targetOwnerId'), undefined)
  assert.equal((await lead(help.id)).kind, 'help')
  assert.equal((await db.doc('crmOpportunities/' + help.id).get()).exists, false)
  assert.equal((await db.collection('resortOutbox').where('id', '==', help.id).get()).size, 1)
  assert.equal((await registerIncoming(db, help.id, 'staff'), await db.collection('resortOutbox').where('id', '==', help.id).get()).size, 1, 'the live listener does not alert twice')
})

test('malformed visitor requests are refused before anything is read', async () => {
  const count = (await saved()).length
  for (const bad of [{enquiryType: 'partner_application'}, {message: ''}, {guests: 0}, {serviceId: '../admins'}, {checkInDate: '20 июня'}, {urgency: 'now'},
    {experienceParty: {children: 1, departure: '09:00'}}, {buyerBrief: {purpose: 'personal', area: 'Bang Tao', contactAllowed: true}},
    {enquiryType: 'purchase_inquiry', buyerBrief: {purpose: 'personal', area: 'Bang Tao', contactAllowed: false}}])
    assert.equal((await ask(bad, {requestId: 'f'.repeat(20)})).status, 400, JSON.stringify(bad))
  assert.equal((await saved()).length, count)
})

test('group search returns only groups, follows a supergroup move and stays closed to outsiders', async () => {
  const path = '/api/admin/lead-desk/telegram-groups', staff = {'x-user': 'staff'}
  assert.equal((await post(path, {}, {'x-user': 'someone'})).status, 403)
  const relay = globalThis.fetch
  let answer: unknown = {ok: true, result: [
    {message: {chat: {id: 5, type: 'private', first_name: 'Private Person'}, text: 'secret'}},
    {my_chat_member: {chat: {id: -7, type: 'group', title: 'Desk'}}},
    {message: {chat: {id: -7, type: 'group', title: 'Desk'}, migrate_to_chat_id: -1007}},
  ]}
  globalThis.fetch = (async (url: any, init: any) => String(url).endsWith('/getUpdates') ? new Response(JSON.stringify(answer)) : relay(url, init)) as typeof fetch
  try {
    const response = await post(path, {}, staff)
    assert.deepEqual(await response.json(), {groups: [{id: '-1007', title: 'Desk'}]})
    answer = {ok: false}
    assert.equal((await post(path, {}, staff)).status, 502)
    delete process.env.RESORT_TELEGRAM_TOKEN
    assert.equal((await post(path, {}, staff)).status, 422)
  } finally {
    process.env.RESORT_TELEGRAM_TOKEN = 'fixture'
    globalThis.fetch = relay
  }
})
