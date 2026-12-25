// The trip plan on the dedicated demo-onestop emulators and synthetic data: a visitor plans without an account,
// signs in, sends one request for several services, the team replies, and every step shows where it stands.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getAuth} from 'firebase-admin/auth'
import {getFirestore, Timestamp} from 'firebase-admin/firestore'
import {chromium, type Page} from 'playwright'
import {createServer} from 'vite'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8585')
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9595')
const API = 3188, SITE = 5388, base = `http://127.0.0.1:${SITE}/?lang=ru&dest=phuket&`
const app = initializeApp({projectId: 'demo-onestop'})
const db = getFirestore(app), auth = getAuth(app)
const env: NodeJS.ProcessEnv = {...process.env, PORT: String(API), NODE_ENV: 'production', LEDGER_PROJECT_ID: 'demo-onestop',
  STRIPE_SECRET_KEY: '', ALLOW_SIMULATED_PAYMENTS: 'false', PAYMENT_SIGNING_SECRET: crypto.randomUUID()}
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
const scale = process.env.SHOTS ? 2 : 1
const password = crypto.randomUUID(), stamp = Date.now(), email = `trip${stamp}@example.test`
const errors: string[] = []
const ahead = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)
const from = ahead(20), to = ahead(27)

async function visitor(width: number): Promise<Page> {
  const context = await browser.newContext({viewport: {width, height: 900}, deviceScaleFactor: scale, serviceWorkers: 'block'})
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  return page
}
const open = async (page: Page, query: string) => {
  await page.goto(base + query, {waitUntil: 'domcontentloaded', timeout: 90000})
  await page.getByRole('button', {name: 'Понятно'}).click({timeout: 1500}).catch(() => {})
}
const step = (page: Page, id: string) => page.locator(`[data-trip-step="${id}"]`)
const is = async (page: Page, id: string, state: string) => page.locator(`[data-trip-step="${id}"][data-state="${state}"]`).waitFor()
const look = async (page: Page, name: string) => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow ' + name)
  if (process.env.SHOTS) { await page.waitForTimeout(400); await page.screenshot({path: `${process.env.SHOTS}/trip-${name}.png`, fullPage: true}) }
}
const until = async <T,>(read: () => Promise<T | undefined>, what: string): Promise<T> => {
  for (let i = 0; i < 40; i++) { const value = await read(); if (value !== undefined) return value; await new Promise(done => setTimeout(done, 250)) }
  throw Error('Not saved: ' + what)
}

try {
  for (let i = 0; i < 60; i++) {
    if (await fetch(`http://127.0.0.1:${API}/api/payments/rails`).then(() => true, () => false)) break
    await new Promise(done => setTimeout(done, 500))
  }
  const {uid} = await auth.createUser({email, password, emailVerified: true, displayName: 'Demo Guest'})
  await db.doc('appMeta/seedState').set({seeded: true})
  await db.doc('users/' + uid + '/private/profile').set({id: 'profile', userId: uid, email, name: 'Demo Guest', currentRole: 'tourist', activeRoles: ['tourist']})

  // 1. A visitor without an account opens the plan from the phone bar and fills it in.
  const page = await visitor(390)
  await open(page, 'tab=home')
  await page.getByRole('navigation', {name: 'Быстрая навигация'}).getByRole('button', {name: 'Поездка'}).click()
  await page.getByRole('heading', {name: 'План поездки', level: 1}).waitFor()
  assert.match(page.url(), /tab=trip/)
  await page.getByLabel('Прилёт').fill(from)
  await page.getByLabel('Вылет').fill(to)
  await page.getByLabel('Гостей').selectOption('4')
  await step(page, 'flight').getByRole('checkbox').check()
  await is(page, 'flight', 'done')
  await step(page, 'table').getByRole('button', {name: 'Не нужно'}).click()
  await page.locator('[data-trip-skipped]').waitFor()
  await page.getByLabel('Что ещё не забыть').fill('Взять права')
  await page.getByRole('button', {name: 'Добавить', exact: true}).click()
  await page.locator('[data-trip-own]').getByText('Взять права').waitFor()
  await look(page, '1-visitor-phone')
  await page.reload({waitUntil: 'domcontentloaded'})
  await is(page, 'flight', 'done')
  assert.equal(await page.locator('[data-trip-progress]').getAttribute('data-trip-progress'), '1/9')

  // 2. Choosing a home carries the dates and the party into the search.
  await step(page, 'stay').getByRole('button', {name: 'Выбрать жильё'}).click()
  await page.waitForURL(url => url.pathname.startsWith('/phuket/real-estate') && url.searchParams.get('arrival') === from && url.searchParams.get('departure') === to)
  assert.equal(new URL(page.url()).searchParams.get('guests'), '4')
  await page.goBack()
  await is(page, 'flight', 'done')

  // 3. A request without an account: the contact is asked once and the step remembers it.
  await step(page, 'fast').getByRole('button', {name: 'Поручить консьержу'}).click()
  const desk = page.locator('[data-trip-concierge]')
  assert.ok(await desk.getByLabel('Fast Track').isChecked())
  await desk.getByRole('button', {name: 'Отправить заявку'}).click()
  const contact = page.locator('[data-guest-request]')
  await contact.locator('input[autocomplete="name"]').fill('Demo Guest')
  await contact.locator('input[type="tel"]').fill('+66811112233')
  await contact.getByRole('button', {name: 'Отправить заявку'}).click()
  await contact.getByRole('button', {name: 'Готово'}).click()
  await is(page, 'fast', 'asked')
  const guestRow = (await db.collection('enquiries').where('situationCategory', '==', 'trip:fast').get()).docs.map(x => x.data()).find(x => x.checkInDate === from)
  assert.ok(guestRow, 'the visitor request is saved with its step')
  assert.equal(guestRow.guests, 4)

  // 4. Signing in moves the plan to the account.
  await page.evaluate(async ({email, password}) => {
    const sdk = await import('/src/firebase.ts' as string)
    await sdk.signInWithEmailAndPassword(sdk.auth, email, password)
  }, {email, password})
  const plan = await until(async () => (await db.doc(`users/${uid}/relocationTasks/trip_phuket`).get()).get('details') as string | undefined, 'plan')
  assert.match(plan, new RegExp(from))
  await is(page, 'flight', 'done')
  await until(async () => (await db.collection(`users/${uid}/relocationTasks`).where('title', '==', 'Взять права').get()).size === 1 || undefined, 'own item')
  await page.waitForFunction(() => localStorage.getItem('myuno.trip.v1.phuket') === null)

  // 5. One request for a transfer and a car.
  await page.reload({waitUntil: 'domcontentloaded'})
  await step(page, 'transfer').getByRole('button', {name: 'Поручить консьержу'}).click()
  await desk.getByLabel('Автомобиль или байк').check()
  await desk.getByLabel('Комментарий').fill('SU 638, детское кресло')
  await desk.getByRole('button', {name: 'Отправить заявку'}).click()
  await desk.getByText('Ответ появится в этом плане').waitFor()
  await is(page, 'transfer', 'sent')
  await is(page, 'car', 'sent')
  const sent = (await db.collection('enquiries').where('userId', '==', uid).get()).docs
  assert.equal(sent.length, 1)
  assert.equal(sent[0].get('situationCategory'), 'trip:transfer+car')
  assert.equal(sent[0].get('checkInDate'), from)
  assert.equal(sent[0].get('checkOutDate'), to)
  assert.match(sent[0].get('message'), /SU 638/)

  // 6. The team replies and confirms the home. A stranger's booking and another trip stay out.
  const now = Timestamp.now()
  await sent[0].ref.update({status: 'replied', messages: [...sent[0].get('messages') ?? [], {senderRole: 'admin', senderName: 'myUNO', text: 'Есть машина', sentAtText: ahead(0)}]})
  const booking = {id: 'trip-home', userId: uid, stayId: 'villa-demo', stayTitle: 'Вилла для плана', stayOwnerId: 'x', destinationId: 'phuket', clientName: 'Demo Guest',
    clientEmail: email, totalAmount: 1000, monthlyRate: 250, durationMonths: 7, durationUnit: 'days', verticalKey: 'short_term_rental', status: 'active', guestsCount: 4, checkInDate: from, createdAt: now, updatedAt: now}
  await db.doc('bookings/trip-home').set(booking)
  await db.doc('bookings/trip-later').set({...booking, id: 'trip-later', stayTitle: 'Другая поездка', checkInDate: ahead(200)})
  await db.doc('bookings/trip-alien').set({...booking, id: 'trip-alien', userId: 'someone', stayTitle: 'DO NOT SHOW'})
  await open(page, 'tab=trip')
  await is(page, 'stay', 'confirmed')
  await is(page, 'transfer', 'answered')
  await step(page, 'stay').getByText('Вилла для плана').waitFor()
  await page.locator('[data-trip-others]').getByText('Другая поездка').waitFor()
  assert.equal(await page.getByText('DO NOT SHOW').count(), 0)
  assert.ok(await step(page, 'stay').getByRole('checkbox').isDisabled())
  await look(page, '2-account-phone')
  await page.setViewportSize({width: 1280, height: 900})
  await look(page, '3-account-desktop')
  await page.setViewportSize({width: 320, height: 800})
  await look(page, '4-narrow')
  await page.setViewportSize({width: 390, height: 900})

  // 7. The reply and the order open from the step.
  await step(page, 'transfer').getByRole('link', {name: 'Прочитать ответ'}).click()
  await page.locator('#thread-' + sent[0].id).waitFor()
  await open(page, 'tab=trip')
  await step(page, 'stay').getByRole('link', {name: 'Детали заказа'}).click()
  await page.waitForFunction(() => document.activeElement?.id === 'booking-trip-home')
  await look(page, '5-cabinet')
  await page.locator('[data-open-plan]').click()

  // 8. Ticks survive on another device. The life checklist does not show the trip record.
  await step(page, 'insurance').getByRole('checkbox').check()
  await until(async () => /"insurance":"done"/.test((await db.doc(`users/${uid}/relocationTasks/trip_phuket`).get()).get('details')) || undefined, 'insurance')
  await page.goto(`http://127.0.0.1:${SITE}/phuket/life/plan?lang=ru`, {waitUntil: 'domcontentloaded'})
  await page.getByRole('heading', {name: 'Мой план', level: 1}).waitFor()
  assert.equal(await page.getByText('Trip plan').count(), 0)
  assert.equal(await page.getByText('Взять права').count(), 0)

  assert.deepEqual(errors, [])
  console.log('trip plan: ok')
} catch (error) {
  if (process.env.SHOTS) for (const [i, context] of browser.contexts().entries())
    await context.pages()[0]?.screenshot({path: `${process.env.SHOTS}/trip-fail-${i}.png`}).catch(() => {})
  throw error
} finally {
  await browser.close()
  await vite.close()
  api.kill()
  await deleteApp(app)
}
process.exit(process.exitCode ?? 0)
