// Dedicated demo-onestop emulator. The operator's listing desk and phone menu, end to end.
import assert from 'node:assert/strict'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
import {registerListingTrash} from '../server/listingTrash'
import {consoleMenu} from './consoleMenu.mjs'
import {mobileRun} from './mobileHarness.mjs'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595')
const shots = process.env.SHOTS
const app = initializeApp({projectId: 'demo-onestop'})
const db = getFirestore(app)
const web = express().use(express.json())
registerListingTrash(web, {
  db: () => db,
  user: async req => getAuth(app).verifyIdToken((req.get('authorization') ?? '').replace('Bearer ', '')).catch(() => null),
  admin: async user => (await db.doc('admins/' + user.uid).get()).exists,
})
const server = web.listen(0, '127.0.0.1')
await new Promise(done => server.once('listening', done))
try {
  const email = `desk${Date.now()}@example.test`, password = crypto.randomUUID()
  const {uid} = await getAuth(app).createUser({email, password, emailVerified: true})
  const common = {destinationId: 'phuket', ownerId: 'owner', area: 'Kata', image: 'https://images.example.com/boat.jpg', approvalStatus: 'approved', description: 'Synthetic'}
  const batch = db.batch()
  batch.set(db.doc('admins/' + uid), {uid})
  batch.set(db.doc('appMeta/seedState'), {seeded: true})
  const boat = (id: string, titleRu: string) => batch.set(db.doc('charters/' + id), {...common, id, category: 'yacht', title: id, titleRu, pricePerDay: 900, pricePerWeek: 5000, capacity: 6, specs: 'QA crew and fuel included', createdAt: new Date(), updatedAt: new Date()})
  boat('deskone', 'Катер Первый'); boat('desktwo', 'Катер Второй')
  batch.set(db.doc('directOrders/open'), {listingId: 'desktwo', status: 'accepted'})
  await batch.commit()

  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(20000)
    const errors: string[] = []
    p.on('pageerror', e => errors.push(e.message))
    await p.goto(base + '/?lang=ru', {waitUntil: 'domcontentloaded'})
    await p.locator('header button').first().waitFor({timeout: 60000})
    await p.evaluate(async ({email, password}) => {
      const sdk = await import('/src/firebase.ts' as string)
      await sdk.signInWithEmailAndPassword(sdk.auth, email, password)
    }, {email, password})
    await p.goto(base + '/?lang=ru&tab=consoles&role=admin&desk=listings', {waitUntil: 'domcontentloaded'})
    const desk = p.locator('[data-listing-desk]'), menu = consoleMenu(p)
    const row = (id: string) => desk.locator(`[data-record="${id}"]`)
    const act = async (id: string, name: string) => {
      await row(id).getByRole('button').click()
      await p.getByRole('dialog', {name: 'Объект', exact: true}).getByRole('button', {name}).click()
    }
    const agree = () => p.getByRole('button', {name: 'Подтвердить', exact: true}).click()
    const snap = async (name: string) => { if (shots) { await p.waitForTimeout(400); await p.screenshot({path: `${shots}/${name}.png`}) } }
    await row('deskone').waitFor({timeout: 40000})
    assert.equal(await menu.inputValue(), 'listings')

    for (const width of [320, 390, 768, 1024, 1440]) {
      await p.setViewportSize({width, height: 844})
      await p.waitForTimeout(250)
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + width)
      assert.equal(await p.locator('[data-console-bar]').isVisible(), width < 1024, 'bar ' + width)
      await snap('desk-' + width)
    }
    await p.setViewportSize({width: 390, height: 844})

    // The drawer reaches every section, finds one by name and closes with Escape; the bar opens daily sections.
    const drawer = p.locator('[data-console-drawer]')
    assert.deepEqual(await p.locator('[data-console-bar] button').evaluateAll(list => list.map(b => b.querySelector('span')!.textContent)), ['Сегодня', 'Клиенты', 'Каталог', 'Партнёры', 'Деньги', 'Сайт'])
    await menu.current.click()
    await drawer.waitFor()
    await snap('drawer')
    await drawer.getByRole('searchbox').fill('правил')
    assert.ok((await menu.sections()).length < 5)
    // The browser itself uses the first Escape to clear a filled search field.
    await drawer.getByRole('searchbox').fill('')
    await p.keyboard.press('Escape')
    await drawer.waitFor({state: 'hidden'})
    await p.locator('[data-console-bar] button').first().click()
    await desk.waitFor({state: 'detached'})
    await p.goBack()
    await row('deskone').waitFor()

    // Search and edit.
    await desk.getByRole('searchbox').fill('первый')
    await row('desktwo').waitFor({state: 'detached'})
    await row('deskone').getByRole('button').click()
    const card = p.locator('[data-listing-window]')
    await card.getByText('Заявки').waitFor()
    await card.getByText('Нет договора').waitFor()
    await snap('window')
    await card.getByRole('button', {name: 'Изменить'}).click()
    const editor = p.getByRole('dialog', {name: 'Правка объявления'})
    await editor.getByLabel('Название на русском').fill('Катер Новый')
    await editor.getByLabel('Цена за день, USD').fill('950')
    await snap('editor')
    await editor.getByRole('button', {name: 'Сохранить'}).click()
    await editor.waitFor({state: 'hidden'})
    const boatDoc = (await db.doc('charters/deskone').get()).data()!
    assert.deepEqual([boatDoc.titleRu, boatDoc.pricePerDay, boatDoc.approvalStatus], ['Катер Новый', 950, 'approved'])
    await desk.getByRole('searchbox').fill('')

    // Copy, publish the copy, withdraw it.
    await act('deskone', 'Сделать копию')
    const twin = desk.locator('[data-record]').filter({hasText: 'Катер Новый (копия)'})
    await twin.waitFor()
    const twinId = (await twin.getAttribute('data-record'))!
    assert.equal(await twin.getAttribute('data-state'), 'off')
    await act(twinId, 'Опубликовать'); await agree()
    await desk.locator(`[data-record="${twinId}"][data-state=live]`).waitFor()
    await act(twinId, 'Снять с витрины'); await agree()
    await desk.locator(`[data-record="${twinId}"][data-state=off]`).waitFor()

    // Bin and back; a listing with an unfinished order stays.
    await act(twinId, 'Удалить'); await snap('confirm'); await agree()
    await row(twinId).waitFor({state: 'detached'})
    await desk.getByRole('button', {name: /^Корзина/}).click()
    await act(twinId, 'Вернуть из корзины')
    await row(twinId).waitFor({state: 'detached'})
    await desk.getByRole('button', {name: /^Всё/}).click()
    await desk.locator(`[data-record="${twinId}"][data-state=off]`).waitFor()
    await act('desktwo', 'Удалить'); await agree()
    await p.getByText(/Удалить нельзя: незавершённых заказов · 1/).waitFor()
    assert.equal((await db.doc('charters/desktwo').get()).get('approvalStatus'), 'approved')

    // The link sent to a guest finds the listing.
    await p.goto(base + '/?tab=experiences&q=' + encodeURIComponent('deskone') + '&dest=phuket&lang=ru', {waitUntil: 'domcontentloaded'})
    await p.getByText('Катер Новый', {exact: false}).first().waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS listing desk')
  }, undefined, {listingPort: (server.address() as AddressInfo).port} as object)
} finally { server.close(); await deleteApp(app) }
