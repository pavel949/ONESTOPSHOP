import {createHash} from 'node:crypto'
import type {Express, Request} from 'express'
import {FieldValue, Timestamp, type DocumentData, type Firestore, type Query} from 'firebase-admin/firestore'
import {calendarResponse} from '../src/domain/commissionLedger'
import {needsCalendarReview} from '../src/domain/financialSummary'
import {workingDue} from '../src/domain/leadDesk'
import {bot, consoleLink, deskSettings, emailReady, leadKey, reconcilePurchases, sendDeskEmail, syncPurchase, telegramReady, buttonsReady} from './leadDesk'

/**
 * Tells the operator about everything that needs them, not only new enquiries.
 * `ownerAlerts` is server-only (no match in firestore.rules). One document per event, with an id
 * derived from the event, so restarts and parallel instances never send the same alert twice.
 * Texts never carry a guest's name, contact, address or message.
 */
export type AlertKind = 'sos' | 'booking' | 'service' | 'paid' | 'message' | 'purchase' | 'direct' | 'dispute' | 'late' | 'review' | 'test'
type Alert = {
  key: string; kind: AlertKind; ref: string; desk: string; focus: string; destinationId: string; detail: string
  state: 'pending' | 'accepted' | 'closed' | 'sent' | 'failed'
  createdAt: number; nextAt?: number; level: number; attempt: number; telegram: boolean; email: boolean; bell: boolean
}
const titles: Record<AlertKind, [string, string]> = {
  sos: ['SOS: гость просит срочную помощь', 'SOS: a guest needs urgent help'],
  booking: ['Новое бронирование', 'New booking'],
  service: ['Новый заказ услуги', 'New service order'],
  paid: ['Поступила оплата', 'Payment received'],
  message: ['Клиент написал снова', 'New message from a customer'],
  purchase: ['Запрос на покупку недвижимости', 'Property purchase request'],
  direct: ['Новый заказ с оплатой поставщику', 'New order paid to the supplier'],
  dispute: ['Спор ждёт вашего решения', 'A dispute needs your decision'],
  late: ['Гость ждёт: поставщик не ответил в срок', 'A guest is waiting: the supplier missed the deadline'],
  review: ['Ждут проверки', 'Waiting for review'],
  test: ['Проверка уведомлений', 'Test alert'],
}
const MIN = 60000, DAY = 86400000, ZONE = 7 * 3600000
const alerts = (db: Firestore) => db.collection('ownerAlerts')
const keyOf = (value: string) => createHash('sha256').update(value).digest('hex').slice(0, 24)
const safeId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,160}$/.test(v)

type NewAlert = {kind: AlertKind; ref: string; desk: string; focus?: string; destinationId?: unknown; detail?: string; bell?: boolean; once?: string
  /** Moment of the first message. Until then the alert only waits, and it closes itself if the reason is gone. */
  due?: number}
export async function queueAlert(db: Firestore, owner: () => Promise<string>, a: NewAlert, now = Date.now()) {
  const key = keyOf(a.kind + ':' + (a.once ?? a.ref))
  const row: Alert = {key, kind: a.kind, ref: a.ref, desk: a.desk, focus: a.focus ?? a.ref, destinationId: safeId(a.destinationId) ? a.destinationId : '',
    detail: (a.detail ?? '').slice(0, 120), state: 'pending', createdAt: a.due ?? now, nextAt: a.due ?? now, level: 0, attempt: 0,
    telegram: false, email: false, bell: a.bell === false}
  try { await alerts(db).doc(key).create(row) } catch (error) {
    if ((error as {code?: number}).code === 6) return false
    throw error
  }
  await deliver(db, key, owner, now)
  return true
}

/** SOS repeats every 5 minutes for an hour, then every 30 minutes, for up to a day. */
export const sosNext = (createdAt: number, level: number, now: number) =>
  now - createdAt >= DAY ? null : now + (level < 12 ? 5 : 30) * MIN

/** Whether a request still has no answer from the supplier. Bookings and direct orders have ids of their own. */
const waiting = (path: string, row: DocumentData | undefined) => !!row && (path.startsWith('bookings/')
  ? needsCalendarReview(row as never) && !row.calendarDecision : row.status === 'requested')
/** The promised reply time, moved to opening hours: a reminder at 3 a.m. helps nobody. */
async function lateAlert(db: Firestore, path: string, row: DocumentData, base: NewAlert, created: number): Promise<NewAlert[]> {
  if (!waiting(path, row) || !Number.isFinite(created)) return []
  const {hours} = calendarResponse(row as never, undefined, created)
  return [{...base, kind: 'late', once: path, bell: true, due: workingDue(created + hours * 60 * MIN, 0, await deskSettings(db)),
    detail: lines(`Ждём ответа дольше ${hours} ч`, base.detail)}]
}

async function deliver(db: Firestore, key: string, owner: () => Promise<string>, now: number) {
  const ref = alerts(db).doc(key)
  // The claim moves nextAt forward, so a second instance cannot send the same step.
  const a = await db.runTransaction(async tx => {
    const row = (await tx.get(ref)).data() as Alert | undefined
    if (!row || row.state !== 'pending' || !row.nextAt || row.nextAt > now) return
    if (row.kind === 'sos') {
      const sos = await tx.get(db.doc('emergencyRequests/' + row.ref))
      if (!sos.exists || sos.get('status') !== 'new') { tx.update(ref, {state: 'closed', nextAt: FieldValue.delete()}); return }
    }
    if (row.kind === 'late') {
      const path = (row.desk === 'finance' ? 'directOrders/' : 'bookings/') + row.ref
      if (!waiting(path, (await tx.get(db.doc(path))).data())) { tx.update(ref, {state: 'closed', nextAt: FieldValue.delete()}); return }
    }
    tx.update(ref, {nextAt: now + 2 * MIN, attempt: row.attempt + 1})
    return row
  })
  if (!a) return
  const [ru, en] = titles[a.kind]
  const text = [a.level ? `${ru} · напоминание ${a.level}` : ru, a.detail].filter(Boolean).join('\n')
  const link = consoleLink(a.desk, a.focus, a.destinationId)
  const uid = a.bell ? '' : await owner()
  const button = a.kind === 'sos' ? {text: 'Принял', callback_data: 'ack:' + key} : a.kind === 'purchase' ? {text: 'Беру', callback_data: 'take:' + leadKey(a.ref)} : null
  const keyboard = [[
    ...(button && telegramReady() && await buttonsReady(db) ? [button] : []),
    ...(link ? [{text: 'Открыть', url: link}] : []),
  ]]
  const wantEmail = !a.email && emailReady(), wantTelegram = !a.telegram && telegramReady()
  const [telegram, email, bell] = await Promise.all([
    wantTelegram ? bot('sendMessage', {chat_id: process.env.RESORT_TELEGRAM_CHAT, text: `${text}\nmyUNO · ${a.ref}`,
      ...(keyboard[0].length ? {reply_markup: {inline_keyboard: keyboard}} : {})}) : a.telegram,
    wantEmail ? deskSettings(db).then(s => sendDeskEmail(s.emails, 'myUNO · ' + ru, [text, link || a.ref].join('\n\n'))) : a.email,
    uid ? db.doc(`users/${uid}/notifications/alert_${key}`).create({
      id: 'alert_' + key, read: false, createdAt: FieldValue.serverTimestamp(), kind: 'owner_alert', referenceId: a.focus,
      desk: a.desk, destinationId: a.destinationId, titleRu: ru, titleEn: en, bodyRu: a.detail, bodyEn: '',
    }).then(() => true).catch((e: {code?: number}) => e.code === 6) : a.bell,
  ])
  const done = (telegram || !telegramReady()) && (email || !emailReady()) && bell
  const repeat = a.kind === 'sos' ? sosNext(a.createdAt, a.level, now) : null
  // Retry an unfinished delivery with growing pauses, for a day.
  const retry = now - a.createdAt < DAY ? now + Math.min(60, 2 ** Math.min(a.attempt, 6)) * MIN : null
  await db.runTransaction(async tx => {
    // "Принял" may arrive while the message is being sent.
    if ((await tx.get(ref)).get('state') !== 'pending') return
    if (a.kind === 'sos') {
      const next = done ? repeat : retry
      tx.update(ref, done
        // Every reminder goes to Telegram; email joins every third one.
        ? {level: a.level + 1, attempt: 0, bell, telegram: false, email: (a.level + 1) % 3 !== 0, state: next ? 'pending' : 'failed', nextAt: next ?? FieldValue.delete()}
        : {telegram, email, bell, state: next ? 'pending' : 'failed', nextAt: next ?? FieldValue.delete()})
      return
    }
    tx.update(ref, {telegram, email, bell, state: done ? 'sent' : retry ? 'pending' : 'failed', nextAt: done || !retry ? FieldValue.delete() : retry})
  })
}

export async function acceptAlert(db: Firestore, key: string, by: string) {
  return db.runTransaction(async tx => {
    const ref = alerts(db).doc(key), row = (await tx.get(ref)).data() as Alert | undefined
    if (!row || row.kind !== 'sos' || row.state !== 'pending') return false
    // Only stops the reminders. The guest sees "help is on the way" when you dispatch it in the console.
    tx.update(ref, {state: 'accepted', acceptedBy: by.slice(0, 60), acceptedAt: Date.now(), nextAt: FieldValue.delete()})
    return true
  })
}

const phuketDay = (now: number) => new Date(now + ZONE).toISOString().slice(0, 10)
const pendingLists = [['properties', 'approvalStatus'], ['stays', 'approvalStatus'], ['serviceProviders', 'approvalStatus'],
  ['catalogOfferings', 'approvalStatus'], ['charters', 'approvalStatus'], ['partnerAccounts', 'status']] as const
/** One message a day, after opening time, counting what is still waiting. Nothing waiting, no message. */
export async function morningReview(db: Firestore, owner: () => Promise<string>, now = Date.now()) {
  const {open} = await deskSettings(db)
  if (new Date(now + ZONE).toISOString().slice(11, 16) < open) return false
  const once = phuketDay(now)
  if ((await alerts(db).doc(keyOf('review:' + once)).get()).exists) return false
  const counts = await Promise.all(pendingLists.map(([name, field]) =>
    db.collection(name).where(field, '==', 'pending').count().get().then(s => s.data().count)))
  const partners = counts.pop()!, listings = counts.reduce((a, b) => a + b, 0)
  if (!partners && !listings) return false
  return queueAlert(db, owner, {kind: 'review', ref: 'review-' + once, once, desk: listings ? 'admin' : 'partners', focus: '',
    detail: `Объявления: ${listings} · Партнёры: ${partners}`}, now)
}

export async function tickAlerts(db: Firestore, owner: () => Promise<string>, now = Date.now()) {
  const due = await alerts(db).where('nextAt', '<=', now).limit(50).get()
  for (const doc of due.docs) await deliver(db, doc.id, owner, now).catch(() => console.warn('[owner alerts] delivery pending'))
  await morningReview(db, owner, now)
}

const usd = (n: unknown) => typeof n === 'number' && Number.isFinite(n) ? `USD ${n.toFixed(2)}` : ''
const lines = (...parts: unknown[]) => parts.filter(p => typeof p === 'string' && p).join(' · ')
const sosWords: Record<string, string> = {critical: 'критично', high: 'срочно', standard: 'обычная срочность',
  medical: 'медицина', legal: 'юрист, полиция, миграция', property_emergency: 'авария в доме', airport_crisis: 'аэропорт и граница'}

type Source = {query: (since: Date) => Query; alert: (id: string, row: DocumentData, uid: string, db: Firestore) => Promise<NewAlert | NewAlert[] | undefined> | NewAlert | NewAlert[] | undefined}
export const sources = (db: Firestore): Record<string, Source> => {
  const recent = (name: string, field = 'createdAt') => (since: Date) => db.collection(name).where(field, '>=', Timestamp.fromDate(since))
  return {
    sos: {query: recent('emergencyRequests'), alert: (id, r) => r.status === 'new' ? {kind: 'sos', ref: id, desk: 'dispatch', destinationId: r.destinationId,
      detail: lines(sosWords[r.urgency], sosWords[r.category])} : undefined},
    booking: {query: recent('bookings'), alert: async (id, r, uid, store) => {
      if (r.userId === uid || r.directOrderId || r.status === 'cancelled') return
      const a: NewAlert = {kind: 'booking', ref: id, desk: 'owner', destinationId: r.destinationId, bell: r.stayOwnerId !== uid,
        detail: lines(r.stayTitle, r.checkInDate && 'заезд ' + r.checkInDate, usd(r.totalAmount))}
      return [a, ...await lateAlert(store, 'bookings/' + id, r, a, r.createdAt?.toMillis?.())]
    }},
    service: {query: recent('serviceTickets'), alert: (id, r, uid) => r.userId === uid || r.status === 'cancelled' ? undefined
      : {kind: 'service', ref: id, desk: 'provider', destinationId: r.destinationId, detail: lines(r.providerName, r.dateScheduled, usd(r.price))}},
    // A request to buy also waits in the same queue as every other request, with the same clock.
    purchase: {query: recent('investmentInquiries'), alert: async (id, r, uid, store) => {
      await syncPurchase(store, id)
      return r.userId === uid ? undefined
        : {kind: 'purchase', ref: id, desk: 'developers', destinationId: r.destinationId, detail: lines(r.propertyTitle, usd(r.customBudget))}
    }},
    // directOrders keep createdAt as an ISO string.
    direct: {query: since => db.collection('directOrders').where('createdAt', '>=', since.toISOString()), alert: async (id, r, uid, store) => {
      if (r.buyerId === uid) return
      const a: NewAlert = {kind: 'direct', ref: id, desk: 'finance', destinationId: r.destinationId, detail: lines(r.title, r.date, usd(r.amountUsd))}
      return [a, ...await lateAlert(store, 'directOrders/' + id, r, a, Date.parse(r.createdAt))]
    }},
    // One payment may cover several invoices, so it is one alert.
    paid: {query: recent('paymentSessions', 'paidAt'), alert: async (id, r, uid, store) => {
      if (r.status !== 'paid') return
      // Whoever confirms a bank transfer already knows about it.
      if (safeId(r.confirmationId) && (await store.doc('auditLog/' + r.confirmationId).get()).get('by') === uid) return
      const invoice = (await store.collection('invoices').where('paymentReference', '==', id).limit(1).get()).docs[0]
      return {kind: 'paid', ref: id, desk: 'finance', focus: invoice?.id ?? '', destinationId: invoice?.get('destinationId'), detail: usd(r.netAmountUsd)}
    }},
    dispute: {query: since => db.collection('resolutionCases').where('updated', '>=', since.getTime()), alert: (id, r, uid) =>
      r.stage !== 'review' || r.assigned || r.creator === uid ? undefined
        : {kind: 'dispute', ref: id, once: id + ':' + (r.version ?? 0), desk: 'resolution', destinationId: r.destination, detail: lines(r.title)}},
  }
}

/** Live listeners start from the last day (never before first launch), which also catches events missed while offline. */
export async function startOwnerAlerts(db: Firestore, owner: () => Promise<string>) {
  const mark = db.doc('opsSettings/ownerAlerts')
  await mark.create({since: Date.now()}).catch(() => undefined)
  const first = Number((await mark.get()).get('since')) || Date.now()
  const stops = new Map<string, () => void>()
  let stopped = false
  const listen = (name: string, source: Source) => {
    if (stopped) return
    const since = new Date(Math.max(first, Date.now() - DAY))
    stops.set(name, source.query(since).onSnapshot(snap => {
      for (const change of snap.docChanges()) {
        if (change.type === 'removed') continue
        void (async () => {
          const alert = await source.alert(change.doc.id, change.doc.data(), await owner(), db)
          for (const one of [alert ?? []].flat()) await queueAlert(db, owner, one)
        })().catch(() => console.warn('[owner alerts] event pending: ' + name))
      }
    }, () => {
      console.warn('[owner alerts] listener restarting: ' + name)
      setTimeout(() => listen(name, source), 30000).unref()
    }))
  }
  for (const [name, source] of Object.entries(sources(db))) listen(name, source)
  void reconcilePurchases(db).catch(() => console.warn('[owner alerts] purchase requests need review'))
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    void tickAlerts(db, owner).catch(() => console.warn('[owner alerts] review pending')).finally(() => { running = false })
  }, 60000)
  timer.unref()
  return () => { stopped = true; clearInterval(timer); stops.forEach(stop => stop()) }
}

export function registerOwnerAlerts(app: Express, deps: {
  db: () => Firestore | null
  user: (req: Request) => Promise<{uid: string; email?: string} | null>
  owner: () => Promise<string>
}) {
  // Proves the real channels work. Only the platform owner, whose phone it reaches, can send it.
  app.post('/api/admin/owner-alerts/test', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const db = deps.db()
    if (!db) return res.sendStatus(503)
    const user = await deps.user(req)
    if (!user) return res.sendStatus(401)
    if (user.uid !== await deps.owner()) return res.sendStatus(403)
    try {
      const now = Date.now(), ref = 'test-' + Math.floor(now / MIN)
      await queueAlert(db, deps.owner, {kind: 'test', ref, desk: 'overview', focus: '', detail: 'Если вы это видите, канал работает'}, now)
      const row = (await alerts(db).doc(keyOf('test:' + ref)).get()).data() as Alert
      return res.json({telegram: telegramReady() ? row.telegram : null, email: emailReady() ? row.email : null, bell: row.bell})
    } catch { return res.sendStatus(503) }
  })
}
