// Dedicated demo-onestop emulator. An administrator fills a hotel card, a guest reads it on the hotel page.
import assert from 'node:assert/strict'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
import {registerHotelCard} from '../server/hotelCard'
import {mobileRun} from './mobileHarness.mjs'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595')
const shots = process.env.SHOTS
const app = initializeApp({projectId: 'demo-onestop'})
const db = getFirestore(app)
const web = express().use(express.json())
registerHotelCard(web, {
  db: () => db,
  user: async req => getAuth(app).verifyIdToken((req.get('authorization') ?? '').replace('Bearer ', '')).catch(() => null),
  admin: async user => (await db.doc('admins/' + user.uid).get()).exists,
})
const server = web.listen(0, '127.0.0.1')
await new Promise(done => server.once('listening', done))
try {
  const email = `hotel${Date.now()}@example.test`, password = crypto.randomUUID()
  const {uid} = await getAuth(app).createUser({email, password, emailVerified: true})
  const id = 'qahotel' + Date.now(), unitId = 'deluxe'
  const batch = db.batch()
  batch.set(db.doc('admins/' + uid), {uid})
  batch.set(db.doc('appMeta/seedState'), {seeded: true})
  const unit = {unitId, unitCode: 'DLX', name: 'Deluxe', bedrooms: 1, bathrooms: 1, maxGuests: 2, areaSqm: 42, building: 'A', floor: 2, pricePerNight: 120, pricePerMonth: 0, salePrice: 0, availableCount: 8, availabilityStatus: 'available'}
  batch.set(db.doc('properties/' + id), {id, title: 'QA Garden Hotel', description: 'Synthetic hotel', area: 'Kata', address: 'Kata Beach Road', destinationId: 'phuket', ownerId: uid,
    propertyClass: 'hotel', listingScope: 'hotel', dealModes: ['rent_short'], rating: 0, reviewCount: 0, amenities: ['Swimming pool', 'Gym'], houseRules: ['No smoking indoors'], distances: [],
    image: '/bang/homes/layantara-1.webp', galleryImages: ['/bang/homes/layantara-2.webp', '/bang/homes/layantara-3.webp', '/bang/homes/layantara-4.webp'],
    unitSummaries: [unit], minPricePerNight: 120, minPricePerMonth: 0, minSalePrice: 0, approvalStatus: 'approved', createdAt: new Date(), updatedAt: new Date()})
  await batch.commit()

  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(20000)
    const errors: string[] = []
    p.on('pageerror', e => errors.push(e.message))
    const open = async (query: string) => { await p.goto(base + '/?lang=ru&dest=phuket&' + query, {waitUntil: 'domcontentloaded'}); await p.locator('header button').first().waitFor({timeout: 60000}) }
    const widths = async (name: string) => {
      for (const width of [320, 390, 768, 1024, 1440]) {
        await p.setViewportSize({width, height: 844})
        await p.waitForTimeout(300)
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `overflow ${name} ${width}`)
        if (shots && [390, 1440].includes(width)) await p.screenshot({path: `${shots}/${name}-${width}.png`, fullPage: name === 'hotel'})
      }
      await p.setViewportSize({width: 390, height: 844})
    }
    const page = 'tab=stays&project=' + id, menu = p.getByRole('navigation', {name: 'Разделы отеля'})

    // Before the card is filled the page has no empty sections and no menu item for them.
    await open(page)
    await menu.waitFor({timeout: 60000})
    assert.deepEqual(await menu.getByRole('button').allInnerTexts(), ['Номера', 'Условия'])

    await p.evaluate(async ({email, password}) => {
      const sdk = await import('/src/firebase.ts' as string)
      await sdk.signInWithEmailAndPassword(sdk.auth, email, password)
    }, {email, password})
    await open('tab=consoles&role=admin&desk=listings')
    const row = p.locator(`[data-listing-desk] [data-record="${id}"]`)
    await row.waitFor({timeout: 40000})
    const edit = async () => {
      await row.getByRole('button', {name: /^Действия/}).click()
      await p.getByRole('dialog', {name: 'Действия с объявлением'}).getByRole('button', {name: 'Места в отеле'}).click()
    }
    await edit()
    const editor = p.locator('[data-hotel-card]')
    await editor.getByText('Есть в удобствах объекта').waitFor()
    await editor.getByRole('button', {name: '+ Ресторан, бар'}).click()
    await editor.getByLabel('Название на русском').fill('Ресторан «Сад»')
    await editor.getByLabel('Часы работы').fill('7:00–22:00')
    await editor.getByRole('button', {name: '+ Зал, площадка'}).click()
    // A place without a name is refused and the editor points at it.
    await editor.getByRole('button', {name: 'Сохранить', exact: true}).click()
    await editor.getByRole('alert').filter({hasText: 'укажите название'}).waitFor()
    await editor.getByLabel('Название на русском').fill('Большой зал')
    await editor.getByLabel('Театр').fill('250')
    await editor.getByLabel('Банкет').fill('180')
    await editor.getByRole('button', {name: '+ Спортзал'}).first().click()
    await editor.getByLabel('Название на русском').fill('Спортзал')
    await editor.getByLabel('Большой зал, до 250 человек').check()
    await editor.getByLabel('Бассейн', {exact: true}).check()
    await widths('editor')
    await editor.getByRole('button', {name: 'Сохранить', exact: true}).click()
    await editor.waitFor({state: 'detached'})
    assert.equal((await db.doc('hotelCards/' + id).get()).get('places').length, 3)
    await edit()
    assert.equal(await editor.locator('[data-place]').count(), 3)

    await p.evaluate(async () => { const sdk = await import('/src/firebase.ts' as string); await sdk.auth.signOut() })
    await open(page)
    await p.locator('#hotel-events').waitFor()
    assert.deepEqual(await menu.getByRole('button').allInnerTexts(), ['Номера', 'Отель', 'Мероприятия', 'Условия'])
    assert.deepEqual(await p.getByRole('list', {name: 'Чем отличается'}).getByRole('listitem').allInnerTexts(), ['Большой зал, до 250 человек', 'Бассейн'])
    // An event is asked for in the one request form, which names the space that holds the guests.
    await p.locator('#hotel-events').getByRole('button', {name: 'Запросить мероприятие'}).click()
    const ask = p.locator('[data-place-request=event]')
    await ask.getByText('QA Garden Hotel').first().waitFor()
    await ask.getByLabel('Участников').fill('200')
    await ask.getByRole('status').filter({hasText: 'Большой зал, до 250 человек'}).waitFor()
    await ask.getByLabel('Участников').fill('300')
    await ask.getByText('Большой зал, до 250 человек').waitFor({state: 'detached'})
    await p.keyboard.press('Escape')
    await ask.waitFor({state: 'detached'})
    // Rooms come before the hotel's places.
    assert.ok(await p.evaluate(() => !!(document.getElementById('project-available-units')!.compareDocumentPosition(document.getElementById('hotel-places')!) & Node.DOCUMENT_POSITION_FOLLOWING)))
    await menu.getByRole('button', {name: 'Мероприятия'}).click()
    await p.waitForTimeout(1200)
    const top = await p.locator('#hotel-events').evaluate(el => el.getBoundingClientRect().top)
    assert.ok(top > 60 && top < 300, 'menu jump ' + top)
    assert.ok(await menu.evaluate(el => el.getBoundingClientRect().top) < 90, 'menu stays in view')
    await widths('hotel')
    // The resort that ships with the site follows the same page.
    await open('tab=stays&project=layantara-villa-resort')
    await menu.waitFor()
    assert.deepEqual(await menu.getByRole('button').allInnerTexts().then(all => all.slice(0, 5)), ['Виллы', 'Отель', 'Мероприятия', 'Где это', 'Условия'])
    await menu.getByRole('button', {name: 'Отель'}).click()
    await p.waitForTimeout(1500)
    const resortTop = await p.locator('#hotel-places').evaluate(el => el.getBoundingClientRect().top)
    assert.ok(resortTop > 60 && resortTop < 300, 'resort menu jump ' + resortTop)
    assert.ok(await menu.evaluate(el => el.getBoundingClientRect().top) < 90, 'resort menu stays in view')
    assert.deepEqual(errors, [])
    console.log('PASS hotel card: editor, guards, guest page, menu')
  }, undefined, {hotelPort: (server.address() as AddressInfo).port} as object)
} finally { server.close(); await deleteApp(app) }
