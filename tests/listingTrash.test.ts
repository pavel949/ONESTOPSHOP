import {after, before, beforeEach, test} from 'node:test'
import assert from 'node:assert/strict'
import type {Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {registerListingTrash} from '../server/listingTrash'

const projectId = 'demo-listing-trash'
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
const app = initializeApp({projectId}, 'listing-trash')
const db = getFirestore(app)
let server: Server, origin = ''

before(async () => {
  const web = express()
  web.use(express.json())
  registerListingTrash(web, {db: () => db, user: async req => req.get('x-user') ? {uid: req.get('x-user')!} : null, admin: async user => user.uid === 'admin'})
  server = web.listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, {method: 'DELETE'})
})
after(async () => { server.close(); await deleteApp(app) })

const call = async (action: string, body: object, user: string | null = 'admin') => {
  const res = await fetch(origin + '/api/admin/listings/' + action, {method: 'POST',
    headers: {'content-type': 'application/json', ...(user ? {'x-user': user} : {})}, body: JSON.stringify(body)})
  return {status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : null}
}
const trash = async () => (await (await fetch(origin + '/api/admin/listings/trash', {headers: {'x-user': 'admin'}})).json()).rows
const boat = {id: 'boat', title: 'Boat', titleRu: 'Катер', category: 'yacht', ownerId: 'o', partnerId: 'p', rating: 4.9, pricePerDay: 900, featuredPriority: 3, approvalStatus: 'approved'}

test('only an administrator can change listings, and only known collections', async () => {
  await db.doc('charters/boat').set(boat)
  const at = {collection: 'charters', id: 'boat'}
  assert.equal((await call('trash', at, null)).status, 401)
  assert.equal((await call('trash', at, 'guest')).status, 403)
  assert.equal((await call('trash', {collection: 'users', id: 'boat'})).status, 400)
  assert.equal((await call('trash', {collection: 'charters', id: '../x'})).status, 400)
  assert.equal((await call('trash', {collection: 'charters', id: 'none'})).status, 404)
  assert.equal((await call('erase', at)).status, 400)
  assert.equal((await db.doc('charters/boat').get()).get('approvalStatus'), 'approved')
})

test('removal withdraws and hides, keeps the document, and restoring does not put it on sale', async () => {
  await db.doc('serviceProviders/clean').set({id: 'clean', name: 'Clean', approvalStatus: 'approved', verifiedBadge: true})
  const at = {collection: 'serviceProviders', id: 'clean'}
  assert.equal((await call('trash', at)).status, 200)
  const row = (await db.doc('serviceProviders/clean').get()).data()!
  assert.deepEqual([row.approvalStatus, row.verifiedBadge, row.name], ['rejected', false, 'Clean'])
  assert.deepEqual(await trash(), [at])
  assert.equal((await call('restore', at)).status, 200)
  assert.deepEqual(await trash(), [])
  assert.equal((await db.doc('serviceProviders/clean').get()).get('approvalStatus'), 'rejected')
  assert.equal((await call('restore', at)).status, 404)
  assert.deepEqual((await db.collection('auditLog').get()).docs.map(d => d.get('action')).sort(), ['listing_restored', 'listing_trashed'])
})

test('a listing with unfinished orders cannot be removed', async () => {
  await db.doc('charters/boat').set(boat)
  const at = {collection: 'charters', id: 'boat'}
  await db.doc('directOrders/a').set({listingId: 'boat', status: 'accepted'})
  await db.doc('bookings/a').set({stayId: 'boat', status: 'confirmed', directOrderId: 'a'})
  await db.doc('bookings/old').set({stayId: 'boat', status: 'completed'})
  assert.deepEqual(await call('trash', at), {status: 409, body: {code: 'active_orders', active: 1}})
  assert.equal((await db.doc('charters/boat').get()).get('approvalStatus'), 'approved')
  await db.doc('directOrders/a').update({status: 'cancelled'})
  await db.doc('bookings/a').update({status: 'cancelled'})
  await db.doc('deals/d').set({projectId: 'boat', stage: 'closed'})
  assert.equal((await call('trash', at)).status, 200)
})

test('a copy is withdrawn, keeps the supplier and forgets what belongs to the original; a retry makes no second one', async () => {
  await db.doc('charters/boat').set(boat)
  const at = {collection: 'charters', id: 'boat', requestId: 'r1'}
  const first = await call('copy', at)
  assert.equal(first.status, 200)
  assert.deepEqual((await call('copy', at)).body, first.body)
  assert.equal((await db.collection('charters').get()).size, 2)
  const twin = (await db.doc('charters/' + first.body.id).get()).data()!
  assert.deepEqual([twin.title, twin.titleRu, twin.approvalStatus, twin.partnerId, twin.rating, twin.featuredPriority, twin.id],
    ['Boat (copy)', 'Катер (копия)', 'rejected', 'p', 0, undefined, first.body.id])
  assert.equal((await call('copy', {collection: 'charters', id: 'boat'})).status, 400)
})

test('a home is copied with its room types and rates, a development is not', async () => {
  const home = db.doc('properties/home')
  await home.set({id: 'home', title: 'Home', propertyCode: 'H1', approvalStatus: 'approved', unitSummaries: [{unitId: 'u', name: 'One', unitCode: 'H1-1'}],
    rateCard: {dateOverrides: [{date: '2027-01-01'}], bahtRates: [{unitId: 'u', thb: 100}, {unitId: 'gone', thb: 1}]}})
  await home.collection('unitTypes').doc('u').set({id: 'u', propertyId: 'home', name: 'One', unitCode: 'H1-1'})
  const {status, body} = await call('copy', {collection: 'properties', id: 'home', requestId: 'r'})
  assert.equal(status, 200)
  const twin = (await db.doc('properties/' + body.id).get()).data()!
  const [type] = (await db.collection(`properties/${body.id}/unitTypes`).get()).docs
  assert.deepEqual([type.get('propertyId'), type.get('unitCode'), type.id === 'u'], [body.id, undefined, false])
  assert.deepEqual(twin.unitSummaries, [{unitId: type.id, name: 'One'}])
  assert.deepEqual(twin.rateCard, {bahtRates: [{unitId: type.id, thb: 100}]})
  assert.equal(twin.propertyCode, undefined)
  await home.collection('buildings').doc('b').set({name: 'A'})
  assert.deepEqual(await call('copy', {collection: 'properties', id: 'home', requestId: 'r2'}), {status: 409, body: {code: 'project'}})
})
