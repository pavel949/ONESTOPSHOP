import {createHash} from 'node:crypto'
import type {Express} from 'express'
import {FieldValue, type DocumentData, type Firestore, type Transaction} from 'firebase-admin/firestore'
import {channelName, guestContact, type GuestContactInput} from '../src/domain/guestRequest'
import {revalidateTransfer, roundTripPrice, transferEnquiryFields, type ReviewedTransfer} from '../src/domain/airportTransfer'
import {buyerBrief, type PurchaseBrief} from '../src/domain/buyerBrief'
import {enquiryTarget} from '../src/domain/guestThread'
import {touchPattern} from '../src/domain/attribution'
import {ADMIN_CONTACT_EMAIL, ADMIN_WHATSAPP_DISPLAY} from '../src/utils/contactRouting'
import {estimateTransfer, loadTransferTerms} from './airportTransfer'
import {ledgerDb} from './ledger'
import {drainInbox, intake, openSupport, ownerUid} from './resortInbox'
import {clientIp} from './security'

export type Guest = GuestContactInput & {uid: string}
const sha = (value: string) => createHash('sha256').update(value).digest('hex')

/** One phone is one contact in CRM, whatever name the visitor types next time. */
export function guestIdentity(value: unknown): Guest | null {
  const contact = guestContact(value)
  return contact && {...contact, uid: 'guest_' + sha('guest:' + contact.phone).slice(0, 32)}
}

/** First line of the request: the operator must not answer in a thread the guest cannot open. */
export const guestIntro = (guest: Guest) =>
  `Гость без аккаунта, ответьте ему напрямую / No account, reply directly · ${channelName[guest.channel]} ${guest.phone}`

/** In-memory brake per address and per phone. Several instances only loosen it. */
export function createGuestLimiter(perAddress = 20, perPhone = 10, windowMs = 60 * 60000) {
  const seen = new Map<string, {count: number; until: number}>()
  return (ip: string, uid: string, now = Date.now()) => {
    if (seen.size > 5000) for (const [key, row] of seen) if (row.until <= now) seen.delete(key)
    const rows = ([['ip:' + ip, perAddress], ['uid:' + uid, perPhone]] as const).map(([key, max]) => {
      let row = seen.get(key)
      if (!row || row.until <= now) seen.set(key, row = {count: 0, until: now + windowMs})
      row.count++
      return row.count <= max
    })
    return rows.every(Boolean)
  }
}
export const guestAllowed = createGuestLimiter()

/** Two taps at once compete for the same rows, and the loser may give up although the request is saved.
 * Saving is idempotent, so one more run returns the saved request instead of an error. */
const settled = <T>(save: () => Promise<T>) => save().catch(save)

const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : ''

const ID = /^[\w-]{1,128}$/, DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME = /^(([01]\d|2[0-3]):[0-5]\d)?$/
const kinds = ['property_question', 'booking_inquiry', 'rental_booking', 'purchase_inquiry', 'service_enquiry', 'experience_enquiry', 'life_situation']
type Fields = {
  destinationId: string; enquiryType: string; subjectTitle: string; message: string
  propertyId?: string; propertyCode?: string; unitName?: string; serviceId?: string; situationCategory?: string; urgency?: string
  checkInDate?: string; checkOutDate?: string; guests?: number
  buyerBrief?: PurchaseBrief; experienceParty?: {children: number; departure: string}
}

/** What a visitor may say about a request. Recipient, partner and status are never taken from the browser. */
export function guestEnquiryFields(value: unknown): Fields | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, any>
  const given = (key: string) => v[key] !== undefined && v[key] !== null && v[key] !== ''
  const title = typeof v.subjectTitle === 'string' ? v.subjectTitle.trim() : '', message = typeof v.message === 'string' ? v.message.trim() : ''
  if (!kinds.includes(v.enquiryType) || typeof v.destinationId !== 'string' || !ID.test(v.destinationId)) return null
  if (title.length < 2 || message.length < 2 || message.length > 2000) return null
  const out: Fields = {destinationId: v.destinationId, enquiryType: v.enquiryType, subjectTitle: title.slice(0, 200), message}
  for (const key of ['propertyId', 'serviceId'] as const) if (given(key)) {
    if (typeof v[key] !== 'string' || !ID.test(v[key])) return null
    out[key] = v[key]
  }
  for (const [key, max] of [['propertyCode', 40], ['unitName', 140], ['situationCategory', 60]] as const)
    if (given(key)) out[key] = text(v[key], max)
  for (const key of ['checkInDate', 'checkOutDate'] as const) if (given(key)) {
    if (typeof v[key] !== 'string' || !DAY.test(v[key])) return null
    out[key] = v[key]
  }
  if (given('urgency')) {
    if (!['urgent', 'planned', 'relocation'].includes(v.urgency)) return null
    out.urgency = v.urgency
  }
  if (given('guests')) {
    if (!Number.isInteger(v.guests) || v.guests < 1 || v.guests > 100) return null
    out.guests = v.guests
  }
  if (given('buyerBrief')) {
    const b = v.buyerBrief
    const brief = buyerBrief(b.purpose, b.area, b.maxThb === undefined ? '' : String(b.maxThb), b.contactAllowed === true ? 'on' : '')
    if (!brief || v.enquiryType !== 'purchase_inquiry' || out.propertyId || out.serviceId) return null
    out.buyerBrief = brief
  }
  if (given('experienceParty')) {
    const {children, departure} = v.experienceParty
    if (v.enquiryType !== 'experience_enquiry' || !out.serviceId || !out.guests || !out.checkInDate) return null
    if (!Number.isInteger(children) || children < 0 || children >= out.guests || typeof departure !== 'string' || !TIME.test(departure)) return null
    out.experienceParty = {children, departure}
  }
  return out
}

/** Same gate as the rules for signed-in guests: an offer that exists must be approved, local and from an open partner. */
async function supplierOf(db: Firestore, tx: Transaction, fields: Fields): Promise<{targetOwnerId?: string; partnerId?: string} | null> {
  const refs = [
    ...(fields.propertyId ? [db.doc('properties/' + fields.propertyId)] : []),
    ...(fields.serviceId ? ['serviceProviders', 'catalogOfferings', 'charters'].map(name => db.doc(name + '/' + fields.serviceId)) : []),
  ]
  let supplier: DocumentData = {}
  for (const doc of refs.length ? await tx.getAll(...refs) : []) {
    if (!doc.exists) continue
    const listing = doc.data()!
    if (listing.approvalStatus !== 'approved' || listing.destinationId !== fields.destinationId) return null
    if (listing.partnerId && (await tx.get(db.doc('partnerAccounts/' + listing.partnerId))).get('status') !== 'approved') return null
    if (doc.ref.parent.id !== 'properties') supplier = listing
  }
  const targetOwnerId = enquiryTarget(fields.enquiryType, supplier.ownerId)
  if (fields.experienceParty && !targetOwnerId) return null
  return {...(targetOwnerId ? {targetOwnerId} : {}), ...(targetOwnerId && supplier.partnerId ? {partnerId: supplier.partnerId} : {})}
}

export type GuestSubmission = {guest: Guest; fields: Fields; requestId: string; email?: unknown; touch?: unknown}
/** Saves one visitor request together with its CRM card or help alert. A retry returns the same id; null means the offer closed. */
export async function saveGuestEnquiry(db: Firestore, {guest, fields, requestId, email, touch}: GuestSubmission, owner: string): Promise<string | null> {
  const id = 'enq_' + sha(JSON.stringify(['guest-enquiry', guest.uid, requestId]))
  const day = new Date().toISOString().slice(0, 10), now = FieldValue.serverTimestamp()
  const mail = text(email, 161), clientEmail = mail.length <= 160 && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(mail) ? mail : ''
  const body = [guestIntro(guest), fields.message].join('\n').slice(0, 2000)
  return db.runTransaction(async tx => {
    const ref = db.doc('enquiries/' + id)
    if ((await tx.get(ref)).exists) return id
    const supplier = await supplierOf(db, tx, fields)
    if (!supplier) return null
    const enquiry = {
      id, userId: guest.uid, ...fields, ...supplier,
      clientName: guest.name, clientEmail, clientPhone: guest.phone,
      message: body, messages: [{senderRole: 'client', senderName: guest.name, text: body, sentAtText: day}],
      recipientEmail: ADMIN_CONTACT_EMAIL, recipientWhatsApp: ADMIN_WHATSAPP_DISPLAY,
      ...(typeof touch === 'string' && touchPattern.test(touch) ? {touch} : {}),
      status: 'new', createdAtText: day, createdAt: now, updatedAt: now,
    }
    await (fields.enquiryType === 'life_situation' ? openSupport : intake)(db, tx, id, enquiry, owner)
    tx.create(ref, enquiry)
    return id
  })
}

export function registerGuestRequests(app: Express) {
  app.post('/api/guest/enquiry', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const db = ledgerDb()
    if (!db) return res.sendStatus(503)
    const input = req.body ?? {}
    const guest = guestIdentity(input.guest), fields = guestEnquiryFields(input.enquiry)
    const requestId = text(input.requestId, 64)
    if (!guest || !fields || !/^[A-Za-z0-9-]{16,64}$/.test(requestId)) return res.sendStatus(400)
    if (!guestAllowed(clientIp(req), guest.uid)) return res.sendStatus(429)
    try {
      const owner = await ownerUid()
      const id = await settled(() => saveGuestEnquiry(db, {guest, fields, requestId, email: input.email, touch: input.touch}, owner))
      if (!id) return res.sendStatus(409)
      await drainInbox(db, id).catch(() => {})
      return res.json({ok: true, reference: id.slice(4, 12).toUpperCase()})
    } catch {
      return res.sendStatus(503)
    }
  })

  app.post('/api/guest/transfer', async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const db = ledgerDb()
    if (!db) return res.sendStatus(503)
    const input = req.body ?? {}
    const guest = guestIdentity(input.guest)
    const title = text(input.title, 160), message = text(input.message, 1600)
    const requestId = text(input.requestId, 64)
    if (!guest || title.length < 2 || message.length < 2 || !/^[A-Za-z0-9-]{16,64}$/.test(requestId)) return res.sendStatus(400)
    if (!guestAllowed(clientIp(req), guest.uid)) return res.sendStatus(429)
    const review = input.review as ReviewedTransfer
    try {
      // The fare the visitor saw must still be the fare: recompute every leg on the server.
      const terms = await loadTransferTerms(db)
      const current = !!review?.outbound && await revalidateTransfer(review, async leg => {
        const quote = estimateTransfer(leg, terms)
        if (!quote) throw Error('Invalid leg')
        return quote
      }).catch(() => false)
      if (!current) return res.sendStatus(409)
      const id = 'enq_' + sha(JSON.stringify(['guest-transfer', guest.uid, requestId]))
      const day = new Date().toISOString().slice(0, 10)
      const fare = review.inbound ? roundTripPrice(review.quote, review.inbound.quote) : review.quote?.price
      const body = [
        guestIntro(guest), message,
        fare ? `Тариф проверен сервером / Fare checked · ${fare.min === fare.max ? fare.min : fare.min + '–' + fare.max} THB` : 'Цена по запросу / Price on request',
      ].join('\n').slice(0, 2000)
      const owner = await ownerUid()
      const now = FieldValue.serverTimestamp()
      await settled(() => db.runTransaction(async tx => {
        const ref = db.doc('enquiries/' + id)
        if ((await tx.get(ref)).exists) return // a retry after a lost response
        const enquiry = {
          id, userId: guest.uid, destinationId: 'phuket', enquiryType: 'service_enquiry', subjectTitle: title,
          clientName: guest.name, clientEmail: '', clientPhone: guest.phone, ...transferEnquiryFields(review),
          message: body, messages: [{senderRole: 'client', senderName: guest.name, text: body, sentAtText: day}],
          recipientEmail: ADMIN_CONTACT_EMAIL, recipientWhatsApp: ADMIN_WHATSAPP_DISPLAY,
          status: 'new', createdAtText: day, createdAt: now, updatedAt: now,
        }
        await intake(db, tx, id, enquiry, owner)
        tx.create(ref, enquiry)
      }))
      await drainInbox(db, id).catch(() => {})
      return res.json({ok: true, reference: id.slice(4, 12).toUpperCase()})
    } catch {
      return res.sendStatus(503)
    }
  })
}
