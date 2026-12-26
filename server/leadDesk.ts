import {createHash, createHmac, timingSafeEqual} from 'node:crypto'
import type {Express, Request} from 'express'
import {FieldValue, type DocumentData, type Firestore, type Transaction} from 'firebase-admin/firestore'
import {defaultDesk, deskStats, nextReminder, purchaseState, readDesk, type DeskSettings, type Lead} from '../src/domain/leadDesk'
import {ADMIN_CONTACT_EMAIL} from '../src/utils/contactRouting'

// Server-only collections: `leadDesk` (one clock per request) and `opsSettings`. Firestore rules
// have no match for them, so browsers can neither read nor write; everything goes through here.
const leads = (db: Firestore) => db.collection('leadDesk')
const settingsRef = (db: Firestore) => db.doc('opsSettings/leadDesk')

const cache = new WeakMap<Firestore, {at: number; value: DeskSettings}>()
export async function deskSettings(db: Firestore, fresh = false): Promise<DeskSettings> {
  const hit = cache.get(db)
  if (!fresh && hit && Date.now() - hit.at < 30000) return hit.value
  let value = defaultDesk(ADMIN_CONTACT_EMAIL)
  try {
    const saved = await settingsRef(db).get()
    if (saved.exists) value = readDesk(saved.get('value'))
  } catch {
    // Keep the last good settings: a read failure must not change who is alerted.
    console.warn('[lead desk] settings unavailable')
    return hit?.value ?? value
  }
  cache.set(db, {at: Date.now(), value})
  return value
}

const kinds: Record<string, Lead['kind']> = {service_enquiry: 'service', experience_enquiry: 'experience', purchase_inquiry: 'purchase', life_situation: 'help', partner_application: 'partner'}
const kindName: Record<Lead['kind'], string> = {stay: 'Жильё', service: 'Услуга', experience: 'Впечатление', purchase: 'Покупка', help: 'Помощь', partner: 'Партнёр', table: 'Стол', time: 'Спа', event: 'Мероприятие'}

/** Short name of a request inside Telegram buttons. */
export const leadKey = (id: string) => createHash('sha256').update(id).digest('hex').slice(0, 24)

/** Starts the clock inside the CRM intake transaction. No contact details are copied here. */
export function openLead(db: Firestore, tx: Transaction, id: string, row: DocumentData, now = Date.now()) {
  const lead: Lead = {
    id, key: leadKey(id), kind: row.request?.kind ?? kinds[row.enquiryType] ?? 'stay',
    destinationId: String(row.destinationId ?? ''), state: 'open', createdAt: now, level: 0, nextAt: now + 60000,
  }
  tx.create(leads(db).doc(id), lead)
}

const inquiryOf = (db: Firestore, id: string) => db.doc('investmentInquiries/' + id)
// The buyer's browser writes both records at once, see src/domain/purchaseIntent.ts.
const dealOf = (db: Firestore, id: string) => db.doc('deals/deal_' + id)
const purchasePatch = (lead: Lead, inquiry: DocumentData | undefined, deal: DocumentData | undefined, now: number) => {
  if (lead.state === 'answered' || lead.state === 'closed') return
  const state = purchaseState(inquiry, deal)
  if (state === 'open' || state === lead.state) return
  return state === 'taken' ? {state, takenAt: now, takenBy: 'CRM', level: 0, nextAt: now + 60000}
    : {state, nextAt: FieldValue.delete(), ...(state === 'answered' ? {answeredAt: Math.max(now, lead.createdAt), answeredBy: 'CRM'} : {})}
}

/** One clock per request to buy a listed home, whoever sent it. Safe to call any number of times. */
export async function syncPurchase(db: Firestore, id: string, now = Date.now()) {
  if (!/^[\w-]{1,128}$/.test(id)) return
  await db.runTransaction(async tx => {
    const ref = leads(db).doc(id)
    const [snap, inquiry, deal] = await tx.getAll(ref, inquiryOf(db, id), dealOf(db, id))
    const row = inquiry.data(), lead = snap.data() as Lead | undefined
    if (lead) {
      const patch = purchasePatch(lead, row, deal.data(), now)
      if (patch) tx.update(ref, patch)
      return
    }
    if (!row || purchaseState(row, deal.data()) !== 'open') return
    const createdAt = row.createdAt?.toMillis?.() ?? now
    tx.create(ref, {
      id, key: leadKey(id), kind: 'purchase', source: 'investmentInquiries', destinationId: String(row.destinationId ?? ''),
      state: 'open', createdAt, level: 0, title: String(row.propertyTitle ?? '').slice(0, 160),
      ...(Number.isFinite(row.customBudget) && row.customBudget > 0 ? {amountUsd: row.customBudget} : {}),
      // An old request joins the queue quietly: its reminders are long overdue.
      ...(now - createdAt < 86400000 ? {nextAt: now + 60000} : {}),
    } satisfies Lead)
  })
}

/** Catches requests and status changes made while no server was listening. */
export async function reconcilePurchases(db: Firestore, now = Date.now()) {
  const [fresh, waiting] = await Promise.all([
    db.collection('investmentInquiries').where('status', '==', 'new').limit(500).get(),
    leads(db).where('source', '==', 'investmentInquiries').where('state', 'in', ['open', 'taken']).limit(500).get(),
  ])
  const known = new Set(waiting.docs.map(d => d.id))
  const month = now - 30 * 86400000
  const missing = fresh.docs.filter(d => !known.has(d.id) && (d.get('createdAt')?.toMillis?.() ?? 0) >= month).map(d => d.id)
  for (const id of [...known, ...missing]) await syncPurchase(db, id, now)
}

export async function takeLead(db: Firestore, id: string, by: {name: string; uid?: string}, now = Date.now()) {
  return db.runTransaction(async tx => {
    const ref = leads(db).doc(id), deal = db.doc('crmOpportunities/' + id)
    const [snap, card, staff, inquiry] = await tx.getAll(ref, deal, db.doc('admins/' + (by.uid || '-')), inquiryOf(db, id))
    const lead = snap.data() as Lead | undefined
    if (!lead) return {ok: false as const}
    if (lead.state !== 'open') return {ok: false as const, lead}
    const next = {state: 'taken' as const, takenAt: now, takenBy: by.name.slice(0, 60), level: 0, nextAt: now + 60000}
    // Move the CRM card too, but only one nobody has worked on yet.
    if (by.uid && staff.exists && staff.get('active') !== false && card.exists && card.get('userId') !== by.uid &&
      ['intake', 'owner_recovered'].includes(card.get('event')) && card.get('assigned') !== by.uid) {
      const value = {...card.data(), assigned: by.uid, rev: card.get('rev') + 1, event: 'lead_taken', editor: by.uid, updated: FieldValue.serverTimestamp()}
      tx.set(deal, value)
      tx.create(deal.collection('history').doc('lead_taken'), value)
    }
    // The buyer sees in the account that the request is being worked on.
    if (lead.source && inquiry.get('status') === 'new') tx.update(inquiry.ref, {status: 'in_review', updatedAt: FieldValue.serverTimestamp()})
    tx.update(ref, next)
    return {ok: true as const, lead: {...lead, ...next}}
  })
}

/** First answer wins: later messages never improve or worsen the measured time. */
export async function markAnswered(db: Firestore, id: string, by: string, at = Date.now()) {
  return db.runTransaction(async tx => {
    const ref = leads(db).doc(id), lead = (await tx.get(ref)).data() as Lead | undefined
    if (!lead || lead.answeredAt !== undefined || lead.state === 'closed') return false
    tx.update(ref, {state: 'answered', answeredAt: Math.max(at, lead.createdAt), answeredBy: by.slice(0, 60), nextAt: FieldValue.delete()})
    return true
  })
}

/** Opens one record in the console. The app reads `thread` once and keeps it out of browser history. */
export const consoleLink = (desk: string, id = '', destinationId = '') => {
  try {
    const url = new URL('/', process.env.APP_URL)
    for (const [k, v] of Object.entries({tab: 'consoles', role: 'admin', dest: destinationId, desk, thread: id})) if (v) url.searchParams.set(k, v)
    return url.href
  } catch { return '' }
}
const link = (lead: Lead) => lead.kind === 'partner' ? consoleLink('partners', lead.id.replace(/^enq_/, ''), lead.destinationId)
  : consoleLink(lead.source ? 'developers' : 'admin', lead.id, lead.destinationId)
const button = (label: string, action: 'take' | 'done', key: string) => ({text: label, callback_data: action + ':' + key})
// A button does nothing until the webhook is connected, so it is not shown before that.
export const buttonsReady = async (db: Firestore) => (await db.doc('opsSettings/telegram').get()).get('chat') === process.env.RESORT_TELEGRAM_CHAT
const markup = (lead: Lead, buttons: boolean) => ({inline_keyboard: [[
  ...(!buttons ? [] : lead.state === 'open' ? [button('Беру', 'take', lead.key)] : lead.state === 'taken' ? [button('Ответил гостю', 'done', lead.key)] : []),
  ...(link(lead) ? [{text: 'Открыть', url: link(lead)}] : []),
]]})

/** Message for the operators' group. Never carries the guest's name, contact or text. */
export async function telegramNotice(db: Firestore, id: string, isNew: boolean) {
  const lead = (await leads(db).doc(id).get()).data() as Lead | undefined
  if (!lead) return {text: 'myUNO · CRM ' + id}
  return {text: `${isNew ? 'Новая заявка' : 'Обновление заявки'} · ${kindName[lead.kind]}\nmyUNO · CRM ${id}`,
    ...(isNew ? {reply_markup: markup(lead, await buttonsReady(db))} : {})}
}

export const bot = (method: string, body: unknown) => fetch(`https://api.telegram.org/bot${process.env.RESORT_TELEGRAM_TOKEN}/${method}`, {
  method: 'POST', redirect: 'error', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
}).then(async r => r.ok && (await r.json())?.ok === true).catch(() => false)
/** Groups the bot was added to or can read, so nobody has to dig an id out of a raw Telegram answer. null: Telegram refused. */
export async function telegramGroups(): Promise<{id: string; title: string}[] | null> {
  const answer = await fetch(`https://api.telegram.org/bot${process.env.RESORT_TELEGRAM_TOKEN}/getUpdates`, {
    method: 'POST', redirect: 'error', headers: {'content-type': 'application/json'},
    body: JSON.stringify({allowed_updates: ['message', 'my_chat_member']}), signal: AbortSignal.timeout(8000),
  }).then(r => r.ok ? r.json() : null).catch(() => null)
  if (answer?.ok !== true || !Array.isArray(answer.result)) return null
  const groups = new Map<string, string>()
  for (const update of answer.result) {
    const message = update?.message, chat = message?.chat ?? update?.my_chat_member?.chat
    if (chat?.type !== 'group' && chat?.type !== 'supergroup') continue
    groups.set(String(chat.id), String(chat.title || chat.id).slice(0, 120))
    // Telegram gives a group a new id when it becomes a supergroup; the old one stops receiving messages.
    if (message?.migrate_to_chat_id) {
      groups.delete(String(chat.id))
      groups.set(String(message.migrate_to_chat_id), String(chat.title || '').slice(0, 120))
    }
  }
  return Array.from(groups, ([id, title]) => ({id, title}))
}
export const telegramReady = () => !!(process.env.RESORT_TELEGRAM_TOKEN && process.env.RESORT_TELEGRAM_CHAT)
export const emailReady = () => !!(process.env.BREVO_API_KEY && process.env.RESORT_MAIL_FROM)
export const sendDeskEmail = (emails: string[], subject: string, textContent: string) => fetch('https://api.brevo.com/v3/smtp/email', {
  method: 'POST', redirect: 'error', headers: {'api-key': process.env.BREVO_API_KEY!, 'content-type': 'application/json'},
  body: JSON.stringify({sender: {email: process.env.RESORT_MAIL_FROM}, to: emails.map(email => ({email})), subject, textContent}),
  signal: AbortSignal.timeout(9000),
}).then(r => r.ok).catch(() => false)

async function remind(db: Firestore, lead: Lead, s: DeskSettings, owner: string) {
  const text = lead.state === 'open' ? `Заявку никто не взял ${s.takeMinutes * (lead.level + 1)} мин` : `Гость ждёт ответа ${s.replyMinutes} мин · взял(а) ${lead.takenBy}`
  const buttons = telegramReady() && await buttonsReady(db)
  const sent = await Promise.all([
    telegramReady() ? bot('sendMessage', {chat_id: process.env.RESORT_TELEGRAM_CHAT, text: `${text} · ${kindName[lead.kind]}\nmyUNO · CRM ${lead.id}`, reply_markup: markup(lead, buttons)}) : false,
    emailReady() ? sendDeskEmail(s.emails, 'myUNO · ' + text, link(lead) || 'CRM ' + lead.id) : false,
    owner ? db.doc(`users/${owner}/notifications/late_${lead.key}_${lead.state}_${lead.level}`).set({
      id: `late_${lead.key}_${lead.state}_${lead.level}`, read: false, createdAt: FieldValue.serverTimestamp(), referenceId: lead.id,
      ...(lead.source ? {kind: 'owner_alert', desk: 'developers', destinationId: lead.destinationId} : {kind: 'enquiry_new'}),
      titleRu: 'Заявка ждёт ответа', titleEn: 'Request is waiting', bodyRu: text, bodyEn: 'Open CRM',
    }).then(() => true).catch(() => false) : false,
  ])
  return sent.some(Boolean)
}

/** One pass over due clocks. The transaction claims the reminder, so parallel instances send it once. */
export async function tickLeads(db: Firestore, owner: () => Promise<string>, now = Date.now()) {
  const due = await leads(db).where('nextAt', '<=', now).limit(50).get()
  if (due.empty) return 0
  const s = await deskSettings(db), uid = await owner()
  let sent = 0
  for (const doc of due.docs) {
    const claimed = await db.runTransaction(async tx => {
      const purchase = doc.get('source') === 'investmentInquiries'
      const [snap, source, deal] = await tx.getAll(doc.ref, purchase ? inquiryOf(db, doc.id) : db.doc('enquiries/' + doc.id), dealOf(db, doc.id))
      const lead = snap.data() as Lead | undefined
      if (!lead?.nextAt || lead.nextAt > now) return
      if (purchase) {
        const patch = purchasePatch(lead, source.data(), deal.data(), now)
        if (patch) { tx.update(doc.ref, patch); return }
      } else if (!source.exists || source.get('status') === 'closed') { tx.update(doc.ref, {state: 'closed', nextAt: FieldValue.delete()}); return }
      // A reply saved while no instance was running.
      if (!purchase && (source.get('adminReply') || (source.get('messages') ?? []).some((m: DocumentData) => m?.senderRole && m.senderRole !== 'client'))) {
        tx.update(doc.ref, {state: 'answered', answeredBy: 'crm', answeredAt: source.get('updatedAt')?.toMillis?.() ?? now, nextAt: FieldValue.delete()})
        return
      }
      const step = nextReminder(lead, s, now)
      tx.update(doc.ref, {nextAt: step.nextAt ?? FieldValue.delete(), ...(step.due ? {level: lead.level + 1} : {})})
      return step.due ? lead : undefined
    })
    if (!claimed) continue
    if (await remind(db, claimed, s, uid)) sent++
    else await db.runTransaction(async tx => {
      const lead = (await tx.get(doc.ref)).data() as Lead | undefined
      if (lead && lead.state === claimed.state && lead.level === claimed.level + 1) tx.update(doc.ref, {level: claimed.level, nextAt: now + 5 * 60000})
    })
  }
  return sent
}

/** Derived from the bot token, so there is no extra secret to configure. */
export const webhookSecret = (token: string) => createHmac('sha256', token).update('lead-desk-webhook').digest('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

type Actor = {uid: string; email?: string}
export function registerLeadDesk(app: Express, deps: {
  db: () => Firestore | null
  user: (req: Request) => Promise<Actor | null>
  admin: (user: Actor) => Promise<boolean>
  owner: () => Promise<string>
}) {
  app.post('/api/telegram/lead', async (req, res) => {
    const token = process.env.RESORT_TELEGRAM_TOKEN, chat = process.env.RESORT_TELEGRAM_CHAT, db = deps.db()
    if (!token || !chat || !db) return res.sendStatus(404)
    if (!same(String(req.get('x-telegram-bot-api-secret-token') ?? ''), webhookSecret(token))) return res.sendStatus(403)
    const query = req.body?.callback_query
    const match = /^(take|done|ack):([a-f0-9]{24})$/.exec(String(query?.data ?? ''))
    // Only the operators' group may act: a forwarded message has another chat id.
    if (!match || String(query?.message?.chat?.id) !== chat || !Number.isSafeInteger(query?.from?.id)) return res.json({ok: true})
    try {
      if (match[1] === 'ack') {
        const {acceptAlert} = await import('./ownerAlerts')
        const ok = await acceptAlert(db, match[2], String(query.from.first_name || query.from.username || 'Telegram'))
        await bot('answerCallbackQuery', {callback_query_id: query.id, text: ok ? 'Напоминания остановлены. Свяжитесь с гостем и отметьте выезд в консоли.' : 'Обращение уже обработано'})
        return res.json({ok: true})
      }
      const found = await leads(db).where('key', '==', match[2]).limit(1).get()
      const id = found.docs[0]?.id
      const person = (await deskSettings(db)).operators.find(o => o.telegramId === String(query.from.id))
      const name = person?.name || String(query.from.first_name || query.from.username || 'Telegram').slice(0, 60)
      let answer = 'Заявка не найдена'
      if (id && match[1] === 'take') {
        const result = await takeLead(db, id, {name, uid: person?.uid})
        answer = result.ok ? 'Заявка ваша. Ответьте гостю и нажмите «Ответил гостю».'
          : result.lead?.takenBy ? 'Уже взял(а) ' + result.lead.takenBy : 'Заявка уже обработана'
      } else if (id) answer = await markAnswered(db, id, name) ? 'Время ответа записано' : 'Ответ уже записан'
      const lead = id ? (await leads(db).doc(id).get()).data() as Lead : undefined
      await Promise.all([
        bot('answerCallbackQuery', {callback_query_id: query.id, text: answer}),
        lead ? bot('editMessageText', {chat_id: chat, message_id: query.message.message_id, reply_markup: markup(lead, true),
          text: `Заявка · ${kindName[lead.kind]} · ${lead.state === 'taken' ? 'взял(а) ' + lead.takenBy : lead.state === 'answered' ? 'ответ дан' + (lead.takenBy ? ' · ' + lead.takenBy : '') : 'ждёт ответственного'}\nmyUNO · CRM ${lead.id}`}) : undefined,
      ])
      return res.json({ok: true})
    } catch {
      return res.sendStatus(503) // Telegram repeats the update
    }
  })

  const staff = async (req: Request) => {
    const user = await deps.user(req)
    return user && await deps.admin(user) ? user : null
  }
  app.get('/api/admin/lead-desk', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const db = deps.db()
    if (!db) return res.sendStatus(503)
    if (!await staff(req)) return res.sendStatus(403)
    await reconcilePurchases(db).catch(() => console.warn('[lead desk] purchase requests need review'))
    const [saved, value, recent] = await Promise.all([settingsRef(db).get(), deskSettings(db, true),
      leads(db).where('createdAt', '>=', Date.now() - 30 * 86400000).orderBy('createdAt', 'desc').limit(2000).get()])
    const rows = recent.docs.map(d => d.data() as Lead)
    return res.json({settings: value, revision: saved.get('revision') ?? 0, stats: deskStats(rows, value),
      waiting: rows.filter(l => l.state === 'open' || l.state === 'taken').reverse().slice(0, 50), channels: {telegram: telegramReady(), email: emailReady()}})
  })
  app.post('/api/admin/lead-desk/:action', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const db = deps.db()
    if (!db) return res.sendStatus(503)
    const user = await staff(req)
    if (!user) return res.sendStatus(403)
    const {action} = req.params, id = req.body?.id
    if (action === 'take' || action === 'answered') {
      if (typeof id !== 'string' || !/^[\w-]{1,128}$/.test(id)) return res.sendStatus(400)
      const name = user.email?.split('@')[0] || 'admin'
      const ok = action === 'take' ? (await takeLead(db, id, {name, uid: user.uid})).ok : await markAnswered(db, id, name)
      return ok ? res.json({ok: true}) : res.sendStatus(409)
    }
    if (action === 'settings') {
      let value: DeskSettings
      try { value = readDesk(req.body?.value) } catch (e) { return res.status(400).json({error: (e as Error).message}) }
      const ok = await db.runTransaction(async tx => {
        const ref = settingsRef(db), current = await tx.get(ref), revision = current.get('revision') ?? 0
        if (revision !== req.body?.revision) return false
        const next = {value, revision: revision + 1, by: user.uid, at: FieldValue.serverTimestamp()}
        tx.set(ref, next)
        tx.create(ref.collection('history').doc(String(next.revision)), next)
        return true
      })
      cache.delete(db)
      return ok ? res.json({ok: true}) : res.sendStatus(409)
    }
    if (action === 'telegram-groups') {
      if (!process.env.RESORT_TELEGRAM_TOKEN) return res.sendStatus(422)
      const groups = await telegramGroups()
      return groups ? res.json({groups}) : res.sendStatus(502)
    }
    if (action === 'telegram') {
      let url = ''
      try { url = new URL('/api/telegram/lead', process.env.APP_URL).href } catch { /* reported below */ }
      if (!telegramReady() || !url.startsWith('https://')) return res.sendStatus(422)
      if (!await bot('setWebhook', {url, secret_token: webhookSecret(process.env.RESORT_TELEGRAM_TOKEN!), allowed_updates: ['callback_query']})) return res.sendStatus(502)
      await db.doc('opsSettings/telegram').set({chat: process.env.RESORT_TELEGRAM_CHAT, by: user.uid, at: FieldValue.serverTimestamp()})
      return res.json({ok: true})
    }
    return res.sendStatus(404)
  })

  let running = false
  setInterval(() => {
    const db = deps.db()
    if (!db || running) return
    running = true
    void tickLeads(db, deps.owner).catch(() => console.warn('[lead desk] reminders need review')).finally(() => { running = false })
  }, 60000).unref()
}
