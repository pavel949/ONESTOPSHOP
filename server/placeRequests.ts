import {createHash, randomBytes} from 'node:crypto'
import type {Express, Request, Response} from 'express'
import {FieldValue, type DocumentData, type Firestore} from 'firebase-admin/firestore'
import {dining} from '../src/data/bangDining'
import {touchPattern} from '../src/domain/attribution'
import {isGuestUid} from '../src/domain/guestRequest'
import {bookable, defaultHotelCard, newDesk, openRules, publicPlaces, type BookingRules, type HotelPlace, type PlaceDesk, type Treatment} from '../src/domain/hotelCard'
import {siteEditId} from '../src/domain/offerEdits'
import {advance, askProblem, canAct, datesBetween, enquiryStatus, guestMessage, guestView, isDay, isLinkToken, isOpen, isTime, kindText, linkPath, localNow, placeLoad, placeView,
  readAsk, readOffer, requestKinds, requestLimits, requestReference, requestText, suggestHall, venueLine, holdExpired, whenText,
  type Actor, type Ask, type PlaceRequest, type RequestAction, type RequestKind} from '../src/domain/placeRequest'
import {resortId} from '../src/domain/resortSearch'
import {ADMIN_CONTACT_EMAIL, ADMIN_WHATSAPP_DISPLAY} from '../src/utils/contactRouting'
import {guestAllowed, guestIdentity, guestIntro, type Guest} from './guestRequest'
import {deskSettings, markAnswered} from './leadDesk'
import {loadBankWire} from './manualPayment'
import {alertOwner, drainInbox, intake} from './resortInbox'
import {clientIp, createRateLimiter} from './security'

// Tables, spa times and events of hotels, the catalogue and guides. One request, one page for the guest,
// one page for the place. `placeLinks` holds the private links and is closed to browsers.
type User = {uid: string; email?: string}
const sha = (value: string) => createHash('sha256').update(value).digest('hex')
const newToken = () => randomBytes(24).toString('base64url')
const ID = /^[\w-]{1,128}$/, today = () => new Date().toISOString().slice(0, 10)
class Refused extends Error { constructor(readonly status: number, readonly code: string) { super(code) } }
const refuse = (status: number, code: string): never => { throw new Refused(status, code) }

type Venue = {
  id: string; kind: RequestKind; destinationId: string; place: string; placeEn: string; hotel: string; map: string; photo: string
  rules: BookingRules; treatments: Treatment[]; halls: HotelPlace[]; desk: PlaceDesk; link: DocumentData
}
const actionKind = {table: 'table', time: 'time', event: 'event'} as const

/** Everything about the place comes from our own records; the browser only names it. Null when it takes no requests now. */
async function loadVenue(db: Firestore, id: string): Promise<Venue | null> {
  const [source, first = '', second = ''] = id.split(':')
  if (!ID.test(first)) return null
  const base = {id, rules: openRules, treatments: [], halls: [], desk: newDesk, hotel: ''}
  if (source === 'hotel') {
    const [saved, property] = await db.getAll(db.doc('hotelCards/' + first), db.doc('properties/' + first))
    const resort = first === resortId
    if (!resort && property.get('approvalStatus') !== 'approved') return null
    const places: HotelPlace[] = saved.exists ? saved.get('places') : defaultHotelCard(first).places
    const place = places.find(p => p.id === second)
    if (!place || !bookable(place)) return null
    const title = String(property.get('title') || (resort ? 'Layantara' : '')), kind = actionKind[place.action as keyof typeof actionKind]
    return {...base, kind, destinationId: String(property.get('destinationId') || 'phuket'), place: place.name, placeEn: place.nameEn, hotel: title, photo: place.photo,
      map: resort ? 'Layantara Villa Resort, Phuket' : [title, property.get('address') || property.get('area')].filter(Boolean).join(', '),
      rules: place.booking ?? openRules, treatments: place.treatments ?? [], halls: kind === 'event' ? places : [], desk: place.desk ?? newDesk,
      link: {enquiryType: kind === 'time' ? 'service_enquiry' : 'experience_enquiry', propertyId: first}}
  }
  if (second) return null
  if (source === 'catalog') {
    const offer = (await db.doc('catalogOfferings/' + first).get()).data()
    if (!offer || offer.approvalStatus !== 'approved' || offer.verticalId !== 'restaurants') return null
    const [partner, schedule] = await db.getAll(db.doc('partnerAccounts/' + (offer.partnerId || '-')), db.doc('slotConfigs/catalogOfferings_' + first))
    if (offer.partnerId && partner.get('status') !== 'approved') return null
    // A restaurant with its own table schedule is booked there, never twice.
    if (schedule.get('ownerId') === offer.ownerId && schedule.get('resources')?.length) refuse(409, 'schedule')
    return {...base, kind: 'table', destinationId: offer.destinationId, place: offer.titleRu || offer.title, placeEn: offer.title, photo: offer.image ?? '',
      map: [offer.title, offer.area].filter(Boolean).join(', '), rules: {...openRules, max: Math.min(100, offer.capacity || 0)},
      link: {enquiryType: 'experience_enquiry', serviceId: first, ...(offer.ownerId ? {targetOwnerId: offer.ownerId} : {}), ...(offer.ownerId && offer.partnerId ? {partnerId: offer.partnerId} : {})}}
  }
  if (source === 'guide') {
    const card = dining.find(x => x.id === first)
    if (!card || card.hidden || (await db.doc('offerEdits/' + siteEditId(first)).get()).get('hidden') === true) return null
    return {...base, kind: 'table', destinationId: 'phuket', place: card.name, placeEn: card.name, photo: card.images[0] ?? '', map: card.name + ', ' + card.address,
      link: {enquiryType: 'experience_enquiry', serviceId: first}}
  }
  return null
}

const links = (db: Firestore) => db.collection('placeLinks')
/** Which request a private link opens, and for whom. */
async function openLink(db: Firestore, token: unknown): Promise<{id: string; role: 'guest' | 'place'} | null> {
  if (!isLinkToken(token)) return null
  const [guest, place] = await Promise.all((['guest', 'place'] as const).map(role => links(db).where(role, '==', token).limit(1).get()))
  return guest.docs[0] ? {id: guest.docs[0].id, role: 'guest'} : place.docs[0] ? {id: place.docs[0].id, role: 'place'} : null
}

export type NewRequest = {uid: string; name: string; phone: string; email: string; guest?: Guest; venue: Venue; ask: Ask; lang: 'ru' | 'en'; requestId: string; touch?: unknown}
export async function createRequest(db: Firestore, input: NewRequest, owner: string) {
  const {venue, ask, lang, uid} = input
  const id = 'enq_' + sha(JSON.stringify(['place-request', uid, input.requestId]))
  let {id: venueId, place, placeEn, photo} = venue
  if (ask.event) {
    // The guest describes the event; the smallest hall that fits it is chosen the same way the form showed.
    const hall = suggestHall(venue.halls, ask.event.seating, ask.guests, venueId.split(':')[2])
    if (hall) { venueId = venueId.replace(/[^:]*$/, hall.id); place = hall.name; placeEn = hall.nameEn; photo = hall.photo }
  }
  const {treatment, ...asked} = ask, chosen = venue.treatments.find(x => x.id === treatment)
  const request: PlaceRequest = {...asked, ...(chosen ? {treatment: chosen} : {}), state: 'asked', revision: 1, lang, venue: venueId, days: datesBetween(ask.date, ask.until),
    place, placeEn, hotel: venue.hotel, map: venue.map, photo, destinationId: venue.destinationId,
    untold: false, tellPlace: false, askedPlace: false, answeredBy: '', question: '', changedAt: Date.now(), open: true}
  const body = [input.guest ? guestIntro(input.guest) : '', requestText(request)].filter(Boolean).join('\n').slice(0, 2000), day = today(), now = FieldValue.serverTimestamp()
  return db.runTransaction(async tx => {
    const ref = db.doc('enquiries/' + id), [saved, link] = await tx.getAll(ref, links(db).doc(id))
    if (saved.exists) return {id, link: String(link.get('guest') ?? '')}
    const enquiry = {
      id, userId: uid, destinationId: venue.destinationId, ...venue.link, subjectTitle: (kindText(ask.kind, lang) + ' · ' + venueLine(request, lang)).slice(0, 200),
      clientName: input.name, clientEmail: input.email, clientPhone: input.phone, ...(input.guest ? {clientChannel: input.guest.channel} : {}),
      checkInDate: ask.date, ...(ask.until && ask.until !== ask.date ? {checkOutDate: ask.until} : {}), guests: ask.guests,
      message: body, messages: [{senderRole: 'client', senderName: input.name, text: body, sentAtText: day}],
      recipientEmail: ADMIN_CONTACT_EMAIL, recipientWhatsApp: ADMIN_WHATSAPP_DISPLAY,
      ...(typeof input.touch === 'string' && touchPattern.test(input.touch) ? {touch: input.touch} : {}),
      request, status: 'new', createdAtText: day, createdAt: now, updatedAt: now,
    }
    await intake(db, tx, id, enquiry, owner)
    const guest = newToken()
    tx.create(links(db).doc(id), {guest, place: newToken(), at: now})
    tx.create(ref, enquiry)
    return {id, link: guest}
  })
}

const words = (r: PlaceRequest, action: RequestAction): string => {
  const ru = r.lang === 'ru'
  switch (action.type) {
    case 'accept': return (ru ? 'Подходит: ' : 'That works: ') + whenText(r, r.lang, true)
    case 'again': return (ru ? 'Другое время: ' : 'Another time: ') + whenText(r, r.lang, true)
    case 'agree': return ru ? 'Предложение принято' : 'Offer accepted'
    case 'cancel': return ru ? 'Запрос отменён' : 'Request cancelled'
    case 'question': return action.text
    default: return ''
  }
}
/** Applies one step inside a transaction. `prepare` sees the current request, checks the step against it and may refuse. */
export async function moveRequest(db: Firestore, id: string, revision: number | null, by: Actor, prepare: (r: PlaceRequest) => Promise<RequestAction> | RequestAction, owner = '') {
  return db.runTransaction(async tx => {
    const ref = db.doc('enquiries/' + id), row = (await tx.get(ref)).data(), current = row?.request as PlaceRequest | undefined
    if (!row || !current) return refuse(404, 'missing')
    // The page was opened before somebody else changed the request.
    if (revision !== null && current.revision !== revision) return refuse(409, 'changed')
    const action = await prepare(current)
    if (!canAct(current, action.type, by)) return refuse(409, 'state')
    let next = advance(current, action, by)
    const account = !isGuestUid(row.userId), told = action.type === 'told' || (next.untold && account)
    if (told && next.untold) next = {...next, untold: false, open: isOpen({...next, untold: false})}
    // The day is over: closing the request needs no message to anybody.
    if (by === 'team' && isOver(next) && ['full', 'cancel'].includes(action.type)) next = {...next, untold: false, tellPlace: false, open: false}
    const text = by === 'guest' ? words(next, action) : action.type === 'reply' ? action.text : told ? guestMessage(next, '', '') : ''
    const messages = row.messages ?? []
    tx.update(ref, {
      request: next, status: enquiryStatus(next), updatedAt: FieldValue.serverTimestamp(), checkInDate: next.date, guests: next.guests,
      // The thread keeps the first message and the latest ones: the rules allow thirty.
      ...(text ? {messages: [...messages.slice(0, 1), ...messages.slice(1).slice(-28), {senderRole: by === 'guest' ? 'client' : 'admin', senderName: by === 'guest' ? row.clientName : 'myUNO', text: text.slice(0, 2000), sentAtText: today()}]} : {}),
    })
    // The place answered through its link: the owner has to know, the guest may still wait for the message.
    if (by === 'place') alertOwner(db, tx, id, owner, 'place:' + next.revision)
    return next
  })
}

const isOver = (r: PlaceRequest) => (r.until || r.date) < localNow(r.destinationId).day
const number = (v: unknown) => Number.isInteger(v) ? v as number : null
/** Reads the step a browser asks for and checks everything that must hold at this moment: dates, places, prices. */
async function readStep(db: Firestore, body: any, r: PlaceRequest, by: Actor): Promise<RequestAction> {
  const action = readAction(body, r), open = {destinationId: r.destinationId, rules: openRules}
  if (isOver(r) && !['told', 'reply', 'place-told', 'question', 'paid', ...(by === 'team' ? ['full', 'cancel'] : [])].includes(action.type)) return refuse(409, 'past')
  if (action.type === 'other' && askProblem({...r, treatment: undefined, date: action.date, time: action.time}, open)) return refuse(400, 'time')
  if (action.type === 'accept' && r.alt && askProblem({...r, treatment: undefined, ...r.alt}, open)) return refuse(409, 'past')
  // An offer is a price for a while: after its deadline the hall may already be sold.
  if (action.type === 'agree' && holdExpired(r)) return refuse(409, 'expired')
  if (action.type === 'again') {
    const venue = await loadVenue(db, r.venue)
    if (!venue) return refuse(409, 'closed')
    const problem = askProblem({...r, treatment: r.treatment?.id, date: action.date, time: action.time, guests: action.guests}, venue)
    if (problem) return refuse(400, problem)
  }
  return action
}
function readAction(body: any, r: PlaceRequest): RequestAction {
  const type = body?.type
  if (type === 'other' || type === 'again') {
    if (!isDay(body.date) || !isTime(body.time)) return refuse(400, 'time')
    return type === 'other' ? {type, date: body.date, time: body.time} : {type, date: body.date, time: body.time, guests: body.guests}
  }
  if (type === 'question' || type === 'reply') {
    const text = typeof body.text === 'string' ? body.text.trim() : ''
    return text.length < 2 || text.length > requestLimits.question ? refuse(400, type) : {type, text}
  }
  if (type === 'offer') try { return {type, offer: readOffer(body.offer, r.destinationId)} } catch (error) { return refuse(400, (error as Error).message) }
  return ['confirm', 'full', 'paid', 'accept', 'agree', 'cancel', 'told', 'place-asked', 'place-told'].includes(type) ? {type} : refuse(400, 'action')
}
/** The private page of one request in the built site: its address is known to the guest or the hotel only. */
export function registerRequestPage(app: Express, template: () => Promise<string>) {
  app.get(/^\/r\/[\w-]{32}$/, async (_req, res) => { res.type('html').send(await template()) })
}
export function registerPlaceRequests(app: Express, deps: {
  db: () => Firestore | null
  user: (req: Request) => Promise<User | null>
  admin: (user: User) => Promise<boolean>
  owner: () => Promise<string>
}) {
  // A private page: not for search engines, not kept by the browser, and its address is not told to other sites.
  app.use('/r', (_req, res, next) => {
    res.set({'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer'})
    next()
  })
  app.use(['/api/places', '/api/admin/places'], createRateLimiter({windowMs: 60000, max: () => 120, key: clientIp}))
  const handle = (run: (db: Firestore, req: Request, res: Response) => Promise<unknown>) => async (req: Request, res: Response) => {
    res.set('Cache-Control', 'private, no-store')
    const db = deps.db()
    if (!db) return res.sendStatus(503)
    try { return await run(db, req, res) } catch (error) {
      if (error instanceof Refused) return res.status(error.status).json({code: error.code})
      console.error('Place request failed', error instanceof Error ? error.name : 'unknown')
      return res.sendStatus(503)
    }
  }
  const staff = async (req: Request) => {
    const user = await deps.user(req)
    return user && await deps.admin(user) ? user : refuse(403, 'staff')
  }

  /** Restaurants and spas of hotels that also take outside guests. */
  app.get('/api/places', handle(async (db, req, res) => {
    const destinationId = String(req.query.dest ?? 'phuket')
    const cards = (await db.collection('hotelCards').where('listed', '==', true).limit(200).get()).docs
    const hotels = cards.length ? await db.getAll(...cards.map(c => db.doc('properties/' + c.id))) : []
    return res.json({places: cards.flatMap((card, i) => {
      const hotel = hotels[i], resort = card.id === resortId
      if ((!resort && hotel.get('approvalStatus') !== 'approved') || (hotel.get('destinationId') || 'phuket') !== destinationId) return []
      return publicPlaces(card.get('places')).filter(p => p.listed && p.outsiders).map(p => ({venue: `hotel:${card.id}:${p.id}`, hotelId: card.id, hotel: hotel.get('title') || (resort ? 'Layantara' : ''), area: hotel.get('area') || '', place: p}))
    })})
  }))

  app.post('/api/places/requests', handle(async (db, req, res) => {
    const input = req.body ?? {}, ask = readAsk(input.ask), user = await deps.user(req).catch(() => null)
    const guest = user ? null : guestIdentity(input.guest), requestId = String(input.requestId ?? '')
    if (!ask || !requestKinds.includes(ask.kind) || typeof input.venue !== 'string' || input.venue.length > 280 || !/^[A-Za-z0-9-]{16,64}$/.test(requestId)) return refuse(400, 'request')
    if (!user && !guest) return refuse(400, 'contact')
    const uid = user?.uid ?? guest!.uid
    if (!guestAllowed(clientIp(req), uid)) return refuse(429, 'limit')
    const venue = await loadVenue(db, input.venue)
    if (!venue || venue.kind !== ask.kind) return refuse(409, 'closed')
    const problem = askProblem(ask, venue)
    if (problem) return refuse(400, problem)
    const profile = user ? (await db.doc(`users/${uid}/private/profile`).get()).data() : undefined
    const save = async () => createRequest(db, {uid, venue, ask, requestId, touch: input.touch, lang: input.lang === 'ru' ? 'ru' : 'en', ...(guest ? {guest} : {}),
      name: guest?.name ?? (String(profile?.name || user?.email?.split('@')[0] || 'Гость').slice(0, 120)), phone: guest?.phone ?? String(profile?.phone ?? '').slice(0, 60), email: user?.email ?? ''}, await deps.owner())
    // Two taps at once: the second run finds the saved request.
    const saved = await save().catch(save)
    await drainInbox(db, saved.id).catch(() => {})
    return res.json({reference: requestReference(saved.id), link: linkPath(saved.link)})
  }))

  // ---- The private page. The link itself is the key, so nothing here needs an account. ----
  app.get('/api/places/link/:token', handle(async (db, req, res) => {
    const link = await openLink(db, req.params.token)
    const row = link && (await db.doc('enquiries/' + link.id).get()).data(), r = row?.request as PlaceRequest | undefined
    if (!link || !row || !r) return refuse(404, 'missing')
    const reference = requestReference(link.id)
    const venue = await loadVenue(db, r.venue).catch(() => null)
    if (link.role === 'place') return res.json({role: 'place', reference, speaks: venue?.desk.lang ?? 'en', request: placeView(r)})
    const settings = await deskSettings(db)
    return res.json({role: 'guest', reference, request: guestView(r), account: !isGuestUid(row.userId), channel: row.clientChannel ?? '', replies: {open: settings.open, close: settings.close},
      venue: venue && {rules: venue.rules}, expired: holdExpired(r),
      bank: r.state === 'accepted' && r.offer?.payee === 'myuno' ? await loadBankWire(db) : null})
  }))
  app.post('/api/places/link/:token', handle(async (db, req, res) => {
    const link = await openLink(db, req.params.token)
    if (!link) return refuse(404, 'missing')
    if (req.body?.type === 'seen') {
      // Opened by a person, not by a messenger preview: the guest knows the answer now.
      if (link.role !== 'guest') return res.json({ok: true})
      const row = (await db.doc('enquiries/' + link.id).get()).data()
      if ((row?.request as PlaceRequest | undefined)?.untold) {
        await moveRequest(db, link.id, null, 'team', () => ({type: 'told'})).catch(() => undefined)
        await markAnswered(db, link.id, 'page').catch(() => undefined)
      }
      return res.json({ok: true})
    }
    const revision = number(req.body?.revision)
    if (revision === null) return refuse(400, 'revision')
    await moveRequest(db, link.id, revision, link.role, r => readStep(db, req.body, r, link.role), link.role === 'place' ? await deps.owner() : '')
    if (link.role === 'place') await drainInbox(db, link.id).catch(() => {})
    return res.json({ok: true})
  }))
  /** An account opens its own request, and a supplier answers for their own place, on the same page. */
  app.post('/api/places/requests/:id/link', handle(async (db, req, res) => {
    const user = await deps.user(req), id = req.params.id
    if (!user) return refuse(401, 'account')
    if (!ID.test(id)) return refuse(400, 'request')
    const row = (await db.doc('enquiries/' + id).get()).data()
    const role = !row?.request ? null : row.userId === user.uid ? 'guest' as const : row.targetOwnerId === user.uid ? 'place' as const : null
    return role ? res.json({link: linkPath(await tokenFor(db, id, role))}) : refuse(404, 'missing')
  }))

  // ---- The team's desk ----
  const view = (id: string, row: DocumentData, link: DocumentData | undefined, extra: object) => ({
    id, reference: requestReference(id), name: row.clientName, phone: row.clientPhone, email: row.clientEmail, channel: row.clientChannel ?? '', account: !isGuestUid(row.userId),
    createdAt: row.createdAt?.toMillis?.() ?? 0, request: row.request as PlaceRequest, guestLink: link?.guest ? linkPath(link.guest) : '', placeLink: link?.place ? linkPath(link.place) : '', ...extra,
  })
  app.get('/api/admin/places/requests', handle(async (db, req, res) => {
    await staff(req)
    const day = isDay(req.query.day) ? req.query.day : localNow('phuket').day, only = String(req.query.id ?? '')
    const [open, dated, one] = await Promise.all([
      db.collection('enquiries').where('request.open', '==', true).limit(200).get(),
      db.collection('enquiries').where('request.days', 'array-contains', day).limit(300).get(),
      ID.test(only) ? db.doc('enquiries/' + only).get() : null,
    ])
    const rows = new Map(open.docs.map(d => [d.id, d.data()]))
    if (one?.get('request')) rows.set(one.id, one.data()!)
    // How busy each place already is on the requested days, from the requests in myUNO only.
    const days = [...new Set([...rows.values()].flatMap(r => (r.request as PlaceRequest).days))], near = new Map<string, {id: string; request: PlaceRequest}>()
    for (let i = 0; i < days.length; i += 30)
      for (const d of (await db.collection('enquiries').where('request.days', 'array-contains-any', days.slice(i, i + 30)).limit(500).get()).docs) near.set(d.id, {id: d.id, request: d.get('request')})
    const all = [...rows.keys()], [tokens, venues] = await Promise.all([
      all.length ? db.getAll(...all.map(id => links(db).doc(id))) : [],
      Promise.all([...new Set([...rows.values()].map(r => r.request.venue as string))].map(async id => [id, await loadVenue(db, id).catch(() => null)] as const)),
    ])
    const venue = new Map(venues)
    const list = all.map((id, i) => {
      const r = rows.get(id)!.request as PlaceRequest, v = venue.get(r.venue)
      return view(id, rows.get(id)!, tokens[i]?.data(), {load: placeLoad([...near.values()], id, r), desk: v?.desk ?? newDesk, rules: v?.rules ?? openRules,
        capacity: r.event ? v?.halls.find(h => h.id === r.venue.split(':')[2])?.seats[r.event.seating] ?? 0 : 0})
    })
    const confirmed = dated.docs.filter(d => d.get('request.state') === 'confirmed').map(d => ({id: d.id, name: d.get('clientName'), request: d.get('request') as PlaceRequest}))
      .sort((a, b) => a.request.time.localeCompare(b.request.time))
    return res.json({requests: list.sort((a, b) => a.createdAt - b.createdAt), day, confirmed})
  }))
  app.post('/api/admin/places/requests/:id', handle(async (db, req, res) => {
    const user = await staff(req), id = req.params.id, revision = number(req.body?.revision), type = String(req.body?.type ?? '')
    if (!ID.test(id) || revision === null) return refuse(400, 'request')
    const next = await moveRequest(db, id, revision, 'team', r => readStep(db, req.body, r, 'team'))
    if (type === 'told' || type === 'reply') await markAnswered(db, id, user.email?.split('@')[0] || 'admin').catch(() => undefined)
    await db.collection('auditLog').add({action: 'place_request_' + type, enquiryId: id, by: user.uid, at: FieldValue.serverTimestamp()})
    return res.json({ok: true, state: next.state, untold: next.untold, revision: next.revision, ...(type === 'place-asked' ? {placeLink: linkPath(await tokenFor(db, id, 'place'))} : {})})
  }))
}

/** The link of one side. Made once, then always the same. */
async function tokenFor(db: Firestore, id: string, role: 'guest' | 'place'): Promise<string> {
  const ref = links(db).doc(id)
  return db.runTransaction(async tx => {
    const saved = await tx.get(ref), known = saved.get(role)
    if (known) return known as string
    const token = newToken()
    tx.set(ref, {[role]: token, at: FieldValue.serverTimestamp()}, {merge: true})
    return token
  })
}
