import {createHash} from 'node:crypto'
import type {Express} from 'express'
import {FieldValue} from 'firebase-admin/firestore'
import {channelName, guestContact, type GuestContactInput} from '../src/domain/guestRequest'
import {revalidateTransfer, roundTripPrice, transferEnquiryFields, type ReviewedTransfer} from '../src/domain/airportTransfer'
import {ADMIN_CONTACT_EMAIL, ADMIN_WHATSAPP_DISPLAY} from '../src/utils/contactRouting'
import {estimateTransfer, loadTransferTerms} from './airportTransfer'
import {ledgerDb} from './ledger'
import {drainInbox, intake, ownerUid} from './resortInbox'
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

const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : ''

export function registerGuestRequests(app: Express) {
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
      await db.runTransaction(async tx => {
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
      })
      await drainInbox(db, id).catch(() => {})
      return res.json({ok: true, reference: id.slice(4, 12).toUpperCase()})
    } catch {
      return res.sendStatus(503)
    }
  })
}
