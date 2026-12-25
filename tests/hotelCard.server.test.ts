import {after, before, beforeEach, test} from 'node:test'
import assert from 'node:assert/strict'
import type {Server} from 'node:http'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getFirestore} from 'firebase-admin/firestore'
import {registerHotelCard} from '../server/hotelCard'
import {newPlace} from '../src/domain/hotelCard'

const projectId = 'demo-hotel-card'
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
const app = initializeApp({projectId}, 'hotel-card')
const db = getFirestore(app)
let server: Server, origin = ''
before(async () => {
  const web = express().use(express.json())
  registerHotelCard(web, {db: () => db, user: async req => req.get('x-user') ? {uid: req.get('x-user')!} : null, admin: async user => user.uid === 'admin'})
  server = web.listen(0, '127.0.0.1')
  await new Promise(done => server.once('listening', done))
  origin = 'http://127.0.0.1:' + (server.address() as AddressInfo).port
})
beforeEach(async () => {
  await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`, {method: 'DELETE'})
})
after(async () => { server.close(); await deleteApp(app) })

const card = {places: [{...newPlace('bar', 'restaurant'), name: 'Бар'}], strengths: ['place:bar']}
const put = async (id: string, body: unknown, user = 'admin') => {
  const res = await fetch(`${origin}/api/admin/hotels/${id}/card`, {method: 'PUT', headers: {'content-type': 'application/json', ...(user ? {'x-user': user} : {})}, body: JSON.stringify(body)})
  return {status: res.status, body: res.headers.get('content-type')?.includes('json') ? await res.json() : null}
}
const guest = async (id: string) => (await (await fetch(`${origin}/api/hotels/${id}/card`)).json())

test('only an administrator saves, only for a hotel that exists', async () => {
  assert.equal((await put('hotel', {card, version: 0}, '')).status, 401)
  assert.equal((await put('hotel', {card, version: 0}, 'guest')).status, 403)
  assert.equal((await put('hotel', {card, version: 0})).status, 404)
  assert.equal((await put('hotel', {card})).status, 400)
  assert.equal((await db.collection('hotelCards').get()).size, 0)
})
test('guests see a card of an approved hotel only, without internal fields', async () => {
  await db.doc('properties/hotel').set({approvalStatus: 'pending'})
  assert.equal((await put('hotel', {card, version: 0})).status, 200)
  assert.deepEqual(await guest('hotel'), {card: null})
  await db.doc('properties/hotel').update({approvalStatus: 'approved'})
  assert.deepEqual(await guest('hotel'), {card})
  assert.deepEqual((await db.collection('auditLog').get()).docs.map(d => [d.get('action'), d.get('listingId'), d.get('by')]), [['hotel_card_saved', 'hotel', 'admin']])
})
test('two windows cannot erase each other, and a bad card changes nothing', async () => {
  await db.doc('properties/hotel').set({approvalStatus: 'approved'})
  assert.equal((await put('hotel', {card, version: 0})).body.version, 1)
  assert.equal((await put('hotel', {card: {places: [], strengths: []}, version: 0})).status, 409)
  const bad = await put('hotel', {card: {...card, places: [{...card.places[0], name: ''}]}, version: 1})
  assert.deepEqual([bad.status, bad.body.code], [400, 'name:0'])
  assert.deepEqual(await guest('hotel'), {card})
})
test('the resort that ships with the site can be saved without a property record', async () => {
  assert.equal((await put('layantara-villa-resort', {card, version: 0})).status, 200)
  assert.deepEqual(await guest('layantara-villa-resort'), {card})
})
