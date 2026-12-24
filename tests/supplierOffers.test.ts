import {after, before, beforeEach, test} from 'node:test'
import assert from 'node:assert/strict'
import type {Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import {readFileSync} from 'node:fs'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getFirestore, Timestamp as AdminTimestamp} from 'firebase-admin/firestore'
import {initializeTestEnvironment, type RulesTestEnvironment} from '@firebase/rules-unit-testing'
import {collection, doc, getDocs, query, serverTimestamp, Timestamp, updateDoc, where} from 'firebase/firestore'
import {maxAttempts, registerSupplierOffers} from '../server/supplierOffers'
import type {FileStore} from '../server/supplierFiles'
import type {Generate} from '../server/offerParser'
import type {OfferDesk} from '../src/services/supplierOffers'

const projectId = 'demo-supplier-offers', emulator = process.env.FIRESTORE_EMULATOR_HOST || ''
assert.match(emulator, /^(localhost|127\.0\.0\.1):\d+$/)
const app = initializeApp({projectId}, 'supplier-offers'), db = getFirestore(app)
const stored = new Map<string, Buffer>()
const files: FileStore = {
  save: async (id, bytes) => { stored.set(id, bytes) }, read: async id => stored.get(id)!, remove: async id => { stored.delete(id) },
  publish: async (id, _type, folder) => `https://files.example.test/${folder}/${id}`,
}
let server: Server, origin = '', reply: unknown, ai: Generate | null, asked: string[] = [], env: RulesTestEnvironment
before(async () => {
  const web = express().use(express.json({limit: '512kb'}))
  registerSupplierOffers(web, {db: () => db, user: async req => req.get('x-user') ? {uid: req.get('x-user')!} : null, admin: async u => u.uid === 'admin', ai: () => ai, rate: async () => 35, files})
  server = web.listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
  const [host, port] = emulator.split(':')
  env = await initializeTestEnvironment({projectId, firestore: {host, port: Number(port), rules: readFileSync('firestore.rules', 'utf8')}})
})
beforeEach(async () => {
  await env.clearFirestore(); stored.clear(); asked = []
  ai = async request => { asked.push(JSON.stringify(request)); if (reply instanceof Error) throw reply; return {text: JSON.stringify(reply)} }
})
after(async () => { server.close(); await env.cleanup(); await deleteApp(app) })

const admin = async (path: string, body?: object, user = 'admin') => {
  const res = await fetch(origin + '/api/admin/offers' + path, {method: body ? 'POST' : 'GET', headers: {'x-user': user, 'content-type': 'application/json'}, body: body && JSON.stringify(body)})
  return {status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : null}
}
const desk = async () => (await admin('?destination=phuket')).body as OfferDesk
const connect = async () => (await admin('/connect', {destination: 'phuket'})).body.token as string
const send = async (token: string, path: string, body: object | Buffer) => {
  const raw = Buffer.isBuffer(body)
  const res = await fetch(origin + '/api/intake/mail/' + path, {method: 'POST', headers: {authorization: 'Bearer ' + token, 'content-type': raw ? 'application/octet-stream' : 'application/json'},
    body: raw ? new Uint8Array(body) : JSON.stringify(body)})
  return {status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : null}
}
const secret = 'PRIVATE-MAIL-TEXT'
const mail = (messageId: string, more = {}) => ({messageId, threadUrl: 'https://mail.google.com/mail/?plid=1', from: 'Sea Co <sales@sea.test>', subject: 'Offer', date: 1000, body: secret, ...more})
const photo = Buffer.concat([Buffer.from('ffd8ff', 'hex'), Buffer.alloc(30000, 1)]), pdf = Buffer.from('%PDF-1.7 contract')
const yacht = {category: 'charter:yacht', title: 'Azimut 55', titleRu: 'Азимут 55', area: 'Чалонг', description: 'Private yacht with a crew.', supplierPrice: 70000, supplierCurrency: 'THB', priceBasis: 'net', unit: 'per_day', details: '55 ft, 2 cabins', capacity: 12, terms: 'Комиссия 15%'}
const answer = (offers: object[], filesRead: object[] = []) => ({supplier: {company: 'Sea Company', phone: '+66 80 000 0000'}, offers, files: filesRead})
async function publish(id: string, change: object = {}, photos?: string[]) {
  const row = (await desk()).drafts.find(d => d.id === id)!
  const saved = await admin('/save', {id, revision: row.revision, fields: {...row.fields, ...change}, photos: photos ?? row.photos})
  assert.equal(saved.status, 200)
  return admin('/publish', {id, revision: saved.body.draft.revision})
}

test('only the connected mailbox can send and only an administrator can read', async () => {
  assert.equal((await send('x', 'check', {ids: []})).status, 401)
  const old = await connect(), token = await connect()
  assert.equal((await send(old, 'check', {ids: []})).status, 401)
  assert.deepEqual((await send(token, 'check', {ids: ['m']})).body, {unseen: ['m']})
  assert.ok(!JSON.stringify((await db.doc('supplierIntake/mail').get()).data()).includes(token))
  assert.equal((await admin('?destination=phuket', undefined, 'guest')).status, 403)
  assert.equal((await admin('/publish', {}, 'guest')).status, 403)
  assert.equal((await admin('/file/private-document', undefined, 'guest')).status, 403)
  assert.equal((await fetch(origin + '/api/admin/offers/file/private-document')).status, 401)
  for (const name of ['suppliers', 'supplierDrafts', 'supplierFiles', 'supplierMessages', 'supplierIntake'])
    await assert.rejects(getDocs(collection(env.authenticatedContext('u', {email_verified: true}).firestore(), name)))
  await admin('/disconnect', {})
  assert.equal((await send(token, 'check', {ids: []})).status, 401)
})

test('an email becomes a supplier, files and a draft that guests see only after approval', async () => {
  const token = await connect()
  const image = (await send(token, 'file?message=m1&name=boat.jpg', photo)).body.id, contract = (await send(token, 'file?message=m1&name=deal.pdf', pdf)).body.id
  assert.deepEqual((await send(token, 'file?message=m1&name=logo.jpg', photo.subarray(0, 900))).body, {skipped: true})
  assert.deepEqual((await send(token, 'file?message=m1&name=fake.pdf', Buffer.from('MZ'))).body, {skipped: true})
  reply = answer([yacht], [{id: image, kind: 'photo'}, {id: contract, kind: 'contract'}])
  assert.equal((await send(token, 'offer', mail('m1'))).status, 200)
  assert.equal((await send(token, 'offer', mail('m1'))).status, 200)
  assert.equal(asked.length, 1, 'the same email is read once')
  assert.deepEqual((await send(token, 'check', {ids: ['m1']})).body, {unseen: []})

  const now = await desk(), [d] = now.drafts
  assert.equal(now.drafts.length, 1)
  assert.deepEqual([d.status, d.fields.guestPrice, d.photos, d.threadUrl], ['draft', null, [], 'https://mail.google.com/mail/?plid=1'])
  // A repeated file upload after completion must keep the existing private ownership and classification.
  assert.deepEqual((await send(token, 'file?message=m1&name=boat.jpg', photo)).body, {id: image})
  assert.equal((await desk()).files.find(f => f.id === image)?.kind, 'photo')
  assert.equal((await desk()).files.find(f => f.id === image)?.supplierId, d.supplierId)
  assert.deepEqual([now.suppliers[0].company, now.suppliers[0].email, now.suppliers[0].phone], ['Sea Company', 'sales@sea.test', '+66 80 000 0000'])
  assert.deepEqual(now.files.map(f => f.kind).sort(), ['contract', 'photo'])
  for (const c of await db.listCollections()) for (const row of (await c.get()).docs) assert.ok(!JSON.stringify(row.data()).includes(secret), 'the email text is not stored')
  const file = await fetch(origin + '/api/admin/offers/file/' + contract, {headers: {'x-user': 'admin'}})
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), pdf)
  assert.match(file.headers.get('content-disposition')!, /^attachment/)

  const guest = env.unauthenticatedContext().firestore(), shelf = () => getDocs(query(collection(guest, 'charters'), where('approvalStatus', '==', 'approved')))
  assert.equal((await shelf()).size, 0)
  assert.deepEqual((await admin('/publish', {id: d.id, revision: d.revision})).body, {code: 'incomplete', gaps: ['guestPrice', 'photo']})
  await db.doc('supplierFiles/scan').set({id: 'scan', supplierId: d.supplierId, contentType: 'image/jpeg', kind: 'contract'})
  assert.equal((await admin('/save', {id: d.id, revision: d.revision, fields: d.fields, photos: ['scan']})).status, 400)
  assert.equal((await admin('/save', {id: d.id, revision: d.revision, fields: d.fields, photos: [contract]})).status, 400)
  assert.equal((await publish(d.id, {guestPrice: 87500}, [image])).status, 200)
  const [card] = (await shelf()).docs
  assert.deepEqual([card.get('pricePerDay'), card.get('pricePerWeek'), card.get('area'), card.get('titleRu')], [2500, 17500, 'Chalong', 'Азимут 55'])
  // Verify the complete public projection, not substrings in machine metadata. Any
  // unexpected key or changed public text/price (including a numeric or string net
  // price, private commission or contact) is a failed privacy check.
  const expected = {id: 'ch_yacht_' + d.id, destinationId: 'phuket', ownerId: 'admin', approvalStatus: 'approved', category: 'yacht',
    title: 'Azimut 55', titleRu: 'Азимут 55', area: 'Chalong', description: 'Private yacht with a crew.', image: `https://files.example.test/admin/${d.id}/${image}`,
    pricePerDay: 2500, pricePerWeek: 17500, capacity: 12, specs: '55 ft, 2 cabins'}
  const assertPrivate = (data: Record<string, unknown>) => {
    const {createdAt, updatedAt, ...publicFields} = data
    assert.ok(createdAt instanceof Timestamp && updatedAt instanceof Timestamp, 'metadata must contain real Firestore timestamps, not arbitrary text')
    assert.deepEqual(publicFields, expected, 'private terms stay private; exact public listing fields only')
  }
  assertPrivate(card.data())
  // Recreate the intermittent failure deterministically: a perfectly valid server
  // timestamp at 70 ms contains 70000 in its nanoseconds serialization. No business
  // field is modified. The guest must still see the exact same safe public card.
  const collision = AdminTimestamp.fromMillis(1700000000070)
  await db.doc('charters/' + card.id).update({createdAt: collision, updatedAt: collision})
  const [sameCard] = (await shelf()).docs
  const sameFields = sameCard.data()
  assert.match(JSON.stringify(sameFields.updatedAt), /70000/, 'timestamp alone reproduces the old false positive')
  assertPrivate(sameFields)
  for (const leak of [{supplierPrice: 70000}, {supplierPrice: '70000'}, {terms: 'Комиссия 15%'}, {email: 'sales@sea.test'},
    {description: 'Private yacht, net 70000'}, {specs: '55 ft, sales@sea.test'}, {description: 'Комиссия 15%'}]) {
    assert.throws(() => assertPrivate({...sameFields, ...leak}), {name: 'AssertionError'}, 'structured check rejects leaked values in both known and unexpected fields')
  }
  // The saved record satisfies the same rules as every other listing, so the operator can edit it later.
  await db.doc('admins/admin').set({uid: 'admin'})
  await updateDoc(doc(env.authenticatedContext('admin', {email_verified: true}).firestore(), 'charters', card.id), {title: 'Azimut 55 Fly', updatedAt: serverTimestamp()})
})

test('a new price in a later email waits for the operator and then reaches the card', async () => {
  const token = await connect(); reply = answer([yacht])
  await send(token, 'offer', mail('m1'))
  let [d] = (await desk()).drafts
  await db.doc('supplierFiles/p').set({id: 'p', supplierId: d.supplierId, contentType: 'image/jpeg'}); stored.set('p', photo)
  await admin('/save', {id: d.id, revision: 1, fields: {...d.fields, guestPrice: 87500, title: 'My title'}, photos: ['p']})
  const {listing} = (await admin('/publish', {id: d.id, revision: 2})).body
  await admin('/supplier', {...(await desk()).suppliers[0], company: 'My name'})
  reply = answer([{...yacht, title: 'Other words', supplierPrice: 80000, replaces: d.id}, {...yacht, replaces: 'someone_else'}])
  await send(token, 'offer', mail('m2', {date: 2000}))
  assert.match(asked[1], new RegExp(d.id))
  const later = await desk()
  assert.equal(later.drafts.length, 2, 'an unknown reference is a new draft')
  assert.equal(later.suppliers[0].company, 'My name')
  d = later.drafts.find(x => x.id === d.id)!
  assert.deepEqual([d.update?.supplierPrice, d.fields.title], [80000, 'My title'])
  const card = () => db.doc(listing.collection + '/' + listing.id).get()
  assert.equal((await card()).get('pricePerDay'), 2500)
  assert.equal((await admin('/update', {id: d.id, revision: d.revision, accept: true, guestPrice: 105000, guestCurrency: 'THB'})).status, 200)
  assert.deepEqual([(await card()).get('pricePerDay'), (await card()).get('pricePerWeek'), (await card()).get('title')], [3000, 21000, 'My title'])
  assert.equal((await admin('/update', {id: d.id, revision: d.revision, accept: true, guestPrice: 1})).status, 409)
})

test('services and homes land in their own collections and pass the listing rules', async () => {
  const token = await connect(), image = (await send(token, 'file?message=m1&name=a.jpg', photo)).body.id
  const massage = {category: 'offer:wellness_nature:Traditional Massage', title: 'Thai massage', area: 'Rawai', description: 'At your villa.', supplierPrice: 1750, supplierCurrency: 'THB', priceBasis: 'retail', unit: 'per_person', details: '1 hour', capacity: 4}
  const villa = {category: 'home:rent', title: 'Villa Rawai', area: 'Rawai', description: 'Three bedroom villa.', supplierPrice: 175000, supplierCurrency: 'THB', priceBasis: 'retail', unit: 'monthly', capacity: 6, bedrooms: 3, bathrooms: 3, areaSqm: 220, propertyClass: 'villa'}
  reply = answer([massage, villa, {...villa, category: 'home:resale', title: 'Condo', unit: 'total', supplierPrice: 7000000, ownership: 'freehold', propertyClass: 'condo'}], [{id: image, kind: 'photo'}])
  await send(token, 'offer', mail('m1'))
  const drafts = (await desk()).drafts
  assert.ok(drafts.every(d => !d.photos.length), 'photos of a mixed email are chosen by the operator')
  await db.doc('admins/admin').set({uid: 'admin'})
  const signed = env.authenticatedContext('admin', {email_verified: true}).firestore()
  for (const d of drafts) {
    const saved = await admin('/save', {id: d.id, revision: d.revision, fields: d.fields, photos: [image]})
    const done = await admin('/publish', {id: d.id, revision: saved.body.draft.revision})
    assert.equal(done.status, 200, JSON.stringify(done.body))
    const {collection: name, id} = done.body.listing
    await updateDoc(doc(signed, name, id), {title: 'Checked by rules', updatedAt: serverTimestamp()})
    if (name === 'properties') for (const u of (await db.collection(`properties/${id}/unitTypes`).get()).docs)
      await updateDoc(doc(signed, u.ref.path), {name: 'Checked', updatedAt: serverTimestamp()})
  }
  assert.equal((await db.doc('catalogVerticals/wellness_nature').get()).get('isActive'), true, 'the section appears with its first card')
  await updateDoc(doc(signed, 'catalogVerticals/wellness_nature'), {sortOrder: 5, updatedAt: serverTimestamp()})
  const [service] = (await db.collection('catalogOfferings').get()).docs
  assert.deepEqual([service.get('priceAmount'), service.get('subcategory')], [50, 'Traditional Massage'])
  const homes = (await db.collection('properties').get()).docs
  assert.deepEqual(homes.map(h => h.get('dealModes')[0]).sort(), ['buy_resale', 'rent_long'])

  const rent = (await desk()).drafts.find(d => d.fields.category === 'home:rent')!
  reply = answer([{...villa, supplierPrice: 210000, replaces: rent.id}])
  await send(token, 'offer', mail('m2'))
  assert.equal((await admin('/update', {id: rent.id, revision: rent.revision + 1, accept: true, guestPrice: 210000, guestCurrency: 'THB'})).status, 200)
  const home = await db.doc('properties/' + rent.listing!.id).get(), unit = (await home.ref.collection('unitTypes').get()).docs[0]
  assert.deepEqual([home.get('minPricePerMonth'), home.get('unitSummaries')[0].pricePerMonth, unit.get('pricePerMonth')], [6000, 6000, 6000])
  await db.doc('catalogVerticals/wellness_nature').update({isActive: false})
  // A section that is off, as the catalogue initializer creates them, still sorts new emails but refuses guests.
  assert.equal((await desk()).sections.find(s => s.id === 'wellness_nature')!.isActive, false)
  reply = answer([massage])
  assert.equal((await send(token, 'offer', mail('m9'))).status, 200)
  const waiting = (await desk()).drafts.find(d => d.status === 'draft' && d.fields.category === massage.category)!
  const ready = await admin('/save', {id: waiting.id, revision: waiting.revision, fields: waiting.fields, photos: [image]})
  assert.deepEqual((await admin('/publish', {id: waiting.id, revision: ready.body.draft.revision})).body, {code: 'inactive'})
  assert.equal((await db.collection('catalogOfferings').get()).size, 1)
})

test('an unreadable email is retried, then left as an empty draft; without AI nothing is lost', async () => {
  const token = await connect()
  ai = null
  assert.equal((await send(token, 'offer', mail('m1'))).status, 503)
  assert.deepEqual([(await desk()).mail.aiReady, (await desk()).mail.lastError], [false, 'no-ai'])
  ai = async () => ({text: 'not json'})
  for (let i = 1; i < maxAttempts; i++) assert.equal((await send(token, 'offer', mail('m1'))).status, 502)
  assert.equal((await desk()).drafts.length, 0)
  assert.equal((await send(token, 'offer', mail('m1', {subject: 'Villas 2027'}))).status, 200)
  const [d] = (await desk()).drafts
  assert.deepEqual([d.parsed, d.fields.title], [false, 'Villas 2027'])
  assert.equal((await admin('/delete', {id: d.id})).status, 200)
  assert.deepEqual((await send(token, 'check', {ids: ['m1']})).body, {unseen: []})
  reply = answer([]); ai = async () => ({text: JSON.stringify(reply)})
  assert.equal((await send(token, 'offer', mail('m3'))).status, 200)
  assert.equal((await desk()).drafts.length, 0, 'a thank-you note makes no draft')
})
