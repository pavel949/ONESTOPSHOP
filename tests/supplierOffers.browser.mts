// Dedicated demo-onestop emulator. An emailed offer on a phone: draft, gaps, publication, guest card.
import assert from 'node:assert/strict'
import type {AddressInfo} from 'node:net'
import express from 'express'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
import {registerSupplierOffers} from '../server/supplierOffers'
import {DEFAULT_THB_PER_USD} from '../src/domain/seasonRules'
import {emptyOffer} from '../src/domain/supplierOffer'
import {consoleMenu} from './consoleMenu.mjs'
import {mobileRun} from './mobileHarness.mjs'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595')
const shots = process.env.SHOTS
const app = initializeApp({projectId: 'demo-onestop'}), db = getFirestore(app)
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const web = express().use(express.json())
registerSupplierOffers(web, {
  db: () => db, ai: () => async () => ({text: '{}'}), rate: async () => DEFAULT_THB_PER_USD,
  user: async req => getAuth(app).verifyIdToken((req.get('authorization') ?? '').replace('Bearer ', '')).catch(() => null),
  admin: async user => (await db.doc('admins/' + user.uid).get()).exists,
  files: {save: async () => {}, read: async () => pixel, remove: async () => {}, publish: async id => 'https://images.example.com/' + id + '.jpg'},
})
const server = web.listen(0, '127.0.0.1')
await new Promise(done => server.once('listening', done))
try {
  const email = `offers${Date.now()}@example.test`, password = crypto.randomUUID()
  const {uid} = await getAuth(app).createUser({email, password, emailVerified: true})
  const batch = db.batch()
  batch.set(db.doc('admins/' + uid), {uid})
  batch.set(db.doc('suppliers/sup'), {id: 'sup', email: 'spa@example.test', company: 'Spa Synthetic', contactName: 'Nok', phone: '+66 80 000 0000', whatsapp: '', website: '', notes: '', threadUrl: 'https://mail.google.com/mail/?plid=1', lastMessageAt: 1})
  batch.set(db.doc('supplierFiles/pic'), {id: 'pic', messageId: 'm', supplierId: 'sup', name: 'spa.png', contentType: 'image/png', size: 70, kind: 'photo', at: 1})
  batch.set(db.doc('supplierFiles/deal'), {id: 'deal', messageId: 'm', supplierId: 'sup', name: 'deal.pdf', contentType: 'application/pdf', size: 70, kind: 'contract', at: 1})
  batch.set(db.doc('supplierDrafts/one'), {id: 'one', destinationId: 'phuket', supplierId: 'sup', threadUrl: 'https://mail.google.com/mail/?plid=1', receivedAt: 1, revision: 1, status: 'draft', photos: [], unread: ['old.doc'], parsed: true,
    fields: {...emptyOffer, category: 'offer:wellness_nature:Traditional Massage', title: 'Synthetic massage', titleRu: 'Массаж из письма', area: 'Rawai', description: 'At your villa.', descriptionRu: 'На вашей вилле.', supplierPrice: 1000, supplierCurrency: 'THB', unit: 'per_person', details: '1 hour', capacity: 4, terms: 'Секретная комиссия'}})
  await batch.commit()

  await mobileRun(async (p, base) => {
    p.setDefaultTimeout(20000)
    const errors: string[] = []
    p.on('pageerror', e => errors.push(e.message))
    const shot = async (name: string) => { if (shots) await p.screenshot({path: `${shots}/${name}.png`, fullPage: true}) }
    const fits = async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll')
    await p.goto(base + '/?lang=ru', {waitUntil: 'domcontentloaded'})
    await p.locator('header button').first().waitFor({timeout: 60000})
    await p.evaluate(async ({email, password}) => {
      const sdk = await import('/src/firebase.ts' as string)
      await sdk.signInWithEmailAndPassword(sdk.auth, email, password)
    }, {email, password})
    await p.goto(base + '/?lang=ru&tab=consoles&role=admin&desk=overview', {waitUntil: 'domcontentloaded'})
    const menu = consoleMenu(p)
    await menu.waitFor()
    await menu.selectOption('offers')
    const inbox = p.locator('[data-offer-inbox]'), editor = p.locator('[data-offer-editor]')
    await inbox.getByRole('button', {name: 'Подключить почту'}).click()
    assert.match(await inbox.getByLabel('Скрипт', {exact: true}).inputValue(), /function setup\(\)/)
    await fits(); await shot('offers-list')
    await inbox.locator('[data-offer="one"] button').click()
    await editor.getByText('До публикации заполните: цена для гостя, фото').waitFor()
    assert.equal(await editor.getByRole('button', {name: 'Опубликовать'}).isDisabled(), true)
    await editor.getByText('old.doc').waitFor()
    await editor.getByText('deal.pdf').waitFor()
    await editor.getByLabel('Цена для гостя').fill('1400')
    await editor.getByRole('button', {name: 'spa.png'}).click()
    await fits(); await shot('offers-editor')
    await editor.getByRole('button', {name: 'Опубликовать'}).click()
    await inbox.getByText('Черновиков нет.').waitFor()
    const saved = (await db.collection('catalogOfferings').get()).docs[0]
    assert.equal(saved.get('approvalStatus'), 'approved')
    await inbox.getByRole('button', {name: /Поставщики/}).click()
    await inbox.locator('[data-supplier="sup"] summary').click()
    await inbox.getByLabel('Контактное лицо').waitFor()
    await fits(); await shot('offers-supplier')

    // The guest: no account, the public storefront.
    await p.evaluate(async () => { const sdk = await import('/src/firebase.ts' as string); await sdk.auth.signOut() })
    await p.goto(base + '/?lang=ru&tab=experiences&dest=phuket&q=' + encodeURIComponent('Массаж из письма'), {waitUntil: 'domcontentloaded'})
    await p.getByText('Массаж из письма').first().waitFor()
    // The guest reads exactly the price the operator typed, although listings are stored in dollars.
    await p.getByText(/1[,\s]400/).first().waitFor()
    assert.equal(await p.getByText('Секретная комиссия').count(), 0)
    await shot('offers-guest')
    assert.deepEqual(errors, [])
  }, undefined, {offersPort: (server.address() as AddressInfo).port} as object)
  console.log('supplier offers: phone journey passed')
} finally {
  server.close()
  await deleteApp(app)
}
