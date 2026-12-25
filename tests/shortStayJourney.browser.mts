// Short stays end to end on the dedicated demo-onestop emulators and synthetic data:
// the operator adds a hotel on a phone, sets its tariffs and bank details; a guest finds it among several
// districts and types, books, and pays by transfer; the operator confirms; the dates are gone for others.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore} from 'firebase-admin/firestore'
import {chromium, type Page} from 'playwright'
import {createServer} from 'vite'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595')
const API = 3187, SITE = 5387, base = `http://127.0.0.1:${SITE}/?lang=ru&`
const app = initializeApp({projectId: 'demo-onestop'})
const db = getFirestore(app), auth = getAuth(app)
const env: NodeJS.ProcessEnv = {...process.env, PORT: String(API), NODE_ENV: 'production', LEDGER_PROJECT_ID: 'demo-onestop',
  STRIPE_SECRET_KEY: '', ALLOW_SIMULATED_PAYMENTS: 'false', PAYMENT_SIGNING_SECRET: crypto.randomUUID()}
// The account must come from the operator's form, as in production.
for (const key of Object.keys(env)) if (key.startsWith('BANK_WIRE')) delete env[key]
const api = spawn('node', ['--import', 'tsx', 'server.ts'], {env, stdio: ['ignore', 'ignore', 'inherit']})
const vite = await createServer({
  server: {hmr: false, watch: null, port: SITE, host: '127.0.0.1', strictPort: true, proxy: {'/api': {target: `http://127.0.0.1:${API}`}}},
  plugins: [{
    name: 'local-sdk', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/src/firebase.ts')) return
      return code.replace('initializeApp(firebaseConfig)', "initializeApp({projectId:'demo-onestop',apiKey:'demo',appId:'demo'})")
        .replace('getFirestore(app, firebaseConfig.firestoreDatabaseId)', "getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8585)")
        .replace('getAuth(app);', "getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9595',{disableWarnings:true});") +
        "\nimport {connectFirestoreEmulator} from 'firebase/firestore'; import {connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth'; export {signInWithEmailAndPassword};"
    },
  }],
})
await vite.listen()
const browser = await chromium.launch({executablePath: process.env.E2E_CHROMIUM || process.env.CHROMIUM_PATH || undefined})
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const password = crypto.randomUUID(), stamp = Date.now()
const errors: string[] = []

async function open(role: string, width: number): Promise<Page> {
  const context = await browser.newContext({viewport: {width, height: 900}, serviceWorkers: 'block'})
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => errors.push(role + ': ' + e.message))
  await page.route('**/*', route => {
    const {hostname} = new URL(route.request().url())
    return hostname === '127.0.0.1' ? route.continue()
      : hostname === 'images.example.com' ? route.fulfill({body: pixel, contentType: 'image/png'}) : route.abort()
  })
  await page.goto(base + 'tab=home', {waitUntil: 'domcontentloaded', timeout: 90000})
  await page.locator('header button').first().waitFor({timeout: 90000})
  await page.evaluate(async ({email, password}) => {
    const sdk = await import('/src/firebase.ts' as string)
    await sdk.signInWithEmailAndPassword(sdk.auth, email, password)
  }, {email: `${role}${stamp}@example.test`, password})
  await page.getByRole('button', {name: 'Понятно'}).click({timeout: 3000}).catch(() => {})
  return page
}
const fits = async (page: Page, where: string) =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + where)

const snap = async (page: Page, name: string) => {
  if (process.env.SHOTS) { await page.waitForTimeout(500); await page.screenshot({path: `${process.env.SHOTS}/stay-${name}.png`}) }
}

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`http://127.0.0.1:${API}/api/payments/rails`).then(() => true, () => false)) break
    await new Promise(done => setTimeout(done, 500))
  }
  for (const role of ['admin', 'guest', 'second']) {
    const {uid} = await auth.createUser({email: `${role}${stamp}@example.test`, password, emailVerified: true})
    if (role === 'admin') await db.doc('admins/' + uid).set({uid})
  }
  await db.doc('appMeta/seedState').set({seeded: true})
  // A home in another district and of another type, to prove that choices add up.
  for (const [id, title, propertyClass, area] of [['qa-villa', 'Вилла Сурин', 'villa', 'Surin'], ['qa-condo', 'Кондо Раваи', 'condo', 'Rawai']]) {
    await db.doc('properties/' + id).set({
      id, title, propertyClass, area, destinationId: 'phuket', dealModes: ['rent_short'], ownershipType: 'freehold',
      minPricePerNight: 100, minPricePerMonth: 0, minSalePrice: 0, occupancyRate: 0, adr: 0, rating: 0, amenities: [],
      unitSummaries: [{unitId: 'u', name: 'Целиком', bedrooms: 1, bathrooms: 1, maxGuests: 2, areaSqm: 40, pricePerNight: 100, pricePerMonth: 0, salePrice: 0, availableCount: 1, photos: []}],
      image: 'https://images.example.com/a.png', description: 'Synthetic', ownerId: 'other', approvalStatus: 'approved',
      legal: {rentalLicense: 'hotel_licensed', reviewedAt: '2026-03-03'}, rateCard: {baseNightlyRate: 100, minNights: 1},
      createdAt: new Date(), updatedAt: new Date(),
    })
  }

  // 1. The operator adds a hotel on a phone.
  const desk = await open('admin', 390)
  await desk.goto(base + 'tab=consoles&role=admin&desk=owner', {waitUntil: 'domcontentloaded'})
  await desk.getByRole('button', {name: 'Добавить объект недвижимости'}).first().click()
  const studio = desk.getByRole('dialog').last()
  const step = (n: number) => studio.getByRole('button', {name: new RegExp(`^${n}\\.`)}).click()
  const after = (label: RegExp) => studio.getByText(label).first().locator('xpath=following::input[1]')
  await studio.getByRole('button', {name: /^Отель/}).click()
  await studio.getByLabel(/^Название/).first().fill('Отель Проверка')
  await studio.locator('select').filter({has: desk.locator('option', {hasText: 'Выберите район'})}).selectOption({label: 'Камала'})
  await studio.getByLabel(/Описание объекта/).fill('Synthetic hotel')
  await step(3)
  await studio.locator('select').filter({has: desk.locator('option', {hasText: 'Есть лицензия отеля'})}).selectOption('hotel_licensed')
  await studio.getByLabel(/Я проверил документы/).check()
  await step(4)
  await after(/^Название варианта/).fill('Стандарт')
  await step(5)
  const cell = (name: string) => studio.getByLabel(name, {exact: true})
  await cell('Обычная ночь · Весь отель').fill('2500')
  await cell('Выходные · Весь отель').fill('3000')
  // An empty category cell promises the hotel price.
  assert.equal(await cell('Обычная ночь · Стандарт').getAttribute('placeholder').then(v => v?.replace(/\D/g, '')), '2500')
  await cell('Обычная ночь · Весь отель').scrollIntoViewIfNeeded()
  await snap(desk, '1-tariffs-phone')
  await desk.setViewportSize({width: 1280, height: 900})
  await cell('Обычная ночь · Весь отель').scrollIntoViewIfNeeded()
  await snap(desk, '1-tariffs-desktop')
  await desk.setViewportSize({width: 390, height: 900})
  await studio.getByRole('button', {name: 'Условия и сборы'}).click()
  await cell('Уборка, ฿ · Весь отель').fill('500')
  await step(6)
  await studio.getByPlaceholder(/images\.unsplash/).fill('https://images.example.com/a.png')
  await studio.getByRole('button', {name: 'Добавить', exact: true}).click()
  // A missing area names the field, not a list of guesses.
  await studio.getByRole('button', {name: /Опубликовать на витрину/}).click()
  await studio.getByText('Стандарт. Укажите общую площадь.').waitFor()
  await after(/^Общая площадь/).fill('32')
  await studio.getByRole('button', {name: /Опубликовать на витрину/}).click()
  await studio.waitFor({state: 'detached'})
  const hotel = (await db.collection('properties').where('title', '==', 'Отель Проверка').get()).docs[0]
  assert.ok(hotel, 'hotel saved')
  assert.equal(hotel.get('approvalStatus'), 'approved')

  // 2. The operator enters the account guests pay to.
  await desk.setViewportSize({width: 1280, height: 900})
  await desk.goto(base + 'tab=consoles&role=admin', {waitUntil: 'domcontentloaded'})
  await desk.locator('aside [data-section="finance"]').click()
  await desk.getByLabel('Получатель', {exact: true}).fill('Synthetic Company')
  await desk.getByLabel('Банк', {exact: true}).fill('Synthetic Bank')
  await desk.getByLabel('Номер счёта').fill('123-4-56789-0')
  await desk.getByRole('button', {name: 'Сохранить реквизиты'}).click()
  await desk.getByRole('button', {name: 'Подтвердить', exact: true}).click()
  await desk.getByText('Реквизиты сохранены').waitFor()

  // 3. A guest picks two districts and two types at once; the chosen dates survive a reload.
  const guest = await open('guest', 390)
  await guest.goto(base + 'tab=stays&dest=phuket&term=nights&arrival=2027-05-07&departure=2027-05-10', {waitUntil: 'domcontentloaded'})
  const card = (name: string) => guest.locator('article[data-offer-card]').filter({hasText: name})
  await card('Кондо Раваи').waitFor()
  await guest.getByRole('button', {name: /^Фильтры/}).click()
  const pick = async (title: string, values: string[]) => {
    const facet = guest.locator('details').filter({has: guest.locator('summary', {hasText: title})}).first()
    await facet.locator('summary').click()
    for (const value of values) await facet.getByRole('checkbox', {name: value, exact: true}).check()
    await facet.getByRole('button', {name: 'Готово'}).click()
  }
  await pick('Район', ['Камала', 'Сурин'])
  await pick('Тип жилья', ['Виллы', 'Отели'])
  await guest.getByRole('button', {name: /К результатам/}).click()
  await card('Кондо Раваи').waitFor({state: 'detached'})
  await card('Вилла Сурин').waitFor()
  // Friday and Saturday 3000, Sunday 2500, cleaning 500.
  await card('Отель Проверка').getByText('9,000 ฿').waitFor()
  await guest.reload({waitUntil: 'domcontentloaded'})
  await card('Отель Проверка').getByText('9,000 ฿').waitFor()
  assert.equal(await card('Кондо Раваи').count(), 0)
  await fits(guest, 'results')
  await snap(guest, '2-results')

  // 4. The guest books and gets the account, the sum and a short code.
  await card('Отель Проверка').getByRole('button', {name: 'Отель Проверка', exact: true}).click()
  const page = guest.getByRole('dialog', {name: 'Отель Проверка'})
  await page.getByRole('button', {name: 'К бронированию'}).waitFor()
  assert.equal(await page.getByText('Картой онлайн').count(), 0, 'no card until Stripe is connected')
  assert.equal(await page.getByText('Мгновенное бронирование').count(), 0)
  await page.getByText('Отмена · Бесплатно до 2 мая').waitFor()
  await snap(guest, '3-listing')
  await page.getByRole('button', {name: 'Забронировать и получить счёт'}).click()
  const pay = page.getByRole('region', {name: 'Как оплатить'})
  await pay.getByText('9,000 ฿').waitFor()
  await pay.getByText('Synthetic Company').waitFor()
  const code = (await pay.locator('code').innerText()).trim()
  assert.match(code, /^[0-9A-F]{8}$/)
  await pay.scrollIntoViewIfNeeded()
  await snap(guest, '4-payment')

  // 5. The only room is held at once: another guest cannot take the same nights.
  const second = await open('second', 390)
  await second.goto(base + `tab=stays&dest=phuket&term=nights&stayId=${hotel.id}&arrival=2027-05-07&departure=2027-05-10`, {waitUntil: 'domcontentloaded'})
  await second.getByRole('dialog', {name: 'Отель Проверка'}).getByText('На эти даты занято').waitFor()
  await snap(second, '5-taken')

  // 6. The operator matches the transfer by the code; the guest sees a paid booking.
  await desk.reload({waitUntil: 'domcontentloaded'})
  await desk.locator('aside [data-section="finance"]').click()
  await desk.locator('div').filter({has: desk.getByText('Код платежа ' + code)}).getByRole('button', {name: 'Сверить поступление'}).last().click()
  const receipt = desk.locator('form').filter({has: desk.locator('input[name="amount"]')})
  const usd = /([\d.]+) USD/.exec(await receipt.innerText())![1]
  await receipt.locator('[name=amount]').fill(usd)
  await receipt.locator('[name=reference]').fill('SYNTH-1')
  await receipt.getByRole('checkbox').check()
  await receipt.getByRole('button', {name: 'Зарегистрировать'}).click()
  await receipt.waitFor({state: 'detached'})
  await guest.goto(base + 'tab=crm-profile&section=stays', {waitUntil: 'domcontentloaded'})
  const booking = guest.locator('[id^="booking-"]').filter({hasText: 'Отель Проверка'})
  await booking.getByText('Счёт: Оплачено').waitFor()
  assert.equal(await booking.getByRole('region', {name: 'Как оплатить'}).count(), 0)
  await fits(guest, 'cabinet')
  await snap(guest, '6-cabinet')

  // 7. The nights reach the occupancy report at hotel and category level.
  await desk.goto(base + 'tab=consoles&role=admin&desk=owner', {waitUntil: 'domcontentloaded'})
  const report = desk.locator('section').filter({has: desk.getByRole('heading', {name: 'Загрузка и доходность'})}).last()
  await report.locator('input[type=month]').fill('2027-05')
  for (const name of ['Отель Проверка', 'Стандарт'])
    assert.match(await report.locator('tr').filter({hasText: name}).first().innerText(), /3 \/ 31/)
  await report.scrollIntoViewIfNeeded()
  await snap(desk, '7-report')

  assert.deepEqual(errors, [])
  console.log('short stay journey: ok')
} catch (error) {
  // What each person saw when it stopped.
  if (process.env.SHOTS) for (const [i, context] of browser.contexts().entries())
    await context.pages()[0]?.screenshot({path: `${process.env.SHOTS}/stay-fail-${i}.png`}).catch(() => {})
  throw error
} finally {
  await browser.close()
  await vite.close()
  api.kill()
  await deleteApp(app)
}
process.exit(process.exitCode ?? 0)
