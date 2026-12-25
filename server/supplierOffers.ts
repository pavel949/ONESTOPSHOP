import {createHash, randomBytes, timingSafeEqual} from 'node:crypto'
import express, {type Express, type Request, type Response} from 'express'
import {FieldValue, type DocumentData, type Firestore} from 'firebase-admin/firestore'
import {buildSeedCatalogVerticals} from '../src/data/seedCatalog'
import {channelMinimums} from '../src/domain/listingChannels'
import {cleanOffer, emptyOffer, offerCategories, offerGaps, offerUpdate, type FileKind, type OfferFields, type OfferUpdate, type SupplierDraft} from '../src/domain/supplierOffer'
import type {CatalogVertical} from '../src/types'
import {buildListing, homePrice, usd} from './offerListing'
import {docxType, parseMail, readable, xlsxType, type Generate, type MailFile} from './offerParser'
import {clientIp, createRateLimiter} from './security'
import type {FileStore} from './supplierFiles'

type Actor = {uid: string, email?: string}
type Result = {status: number, body?: object}
type Deps = {
  db: () => Firestore | null
  user: (req: Request) => Promise<Actor | null>
  admin: (user: Actor) => Promise<boolean>
  ai: () => Generate | null
  rate: (db: Firestore) => Promise<number>
  files: FileStore
}
/** After this many failed readings the email becomes an empty draft, so nothing waits forever unnoticed. */
export const maxAttempts = 5
const maxFile = 25 * 1024 * 1024
const types: Record<string, string> = {pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', docx: docxType, xlsx: xlsxType,
  doc: 'application/msword', xls: 'application/vnd.ms-excel', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', csv: 'text/csv', txt: 'text/plain'}
const starts = (b: Buffer, hex: string) => b.subarray(0, hex.length / 2).toString('hex') === hex
/** The bytes must match the name: a program renamed to .pdf is refused. */
function fileType(name: string, bytes: Buffer): string | null {
  const type = types[name.split('.').pop()?.toLowerCase() ?? '']
  if (!type || !bytes.length) return null
  const ok = type === 'application/pdf' ? bytes.subarray(0, 1024).includes('%PDF-') : type === 'image/jpeg' ? starts(bytes, 'ffd8ff') : type === 'image/png' ? starts(bytes, '89504e47')
    : type === 'image/webp' ? bytes.toString('latin1', 8, 12) === 'WEBP' : type.includes('openxmlformats') ? starts(bytes, '504b0304')
    : type === 'application/msword' || type === 'application/vnd.ms-excel' ? starts(bytes, 'd0cf11e0') : !bytes.includes(0)
  return ok ? type : null
}
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const short = (s: string) => hash(s).slice(0, 24)
const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''
const validId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,128}$/.test(v)
const millis = (v: unknown) => Number.isSafeInteger(v) && (v as number) > 0 ? v as number : Date.now()
const gmailLink = (v: unknown) => { try { const u = new URL(String(v)); return u.origin === 'https://mail.google.com' && String(v).length <= 500 ? u.href : '' } catch { return '' } }
/** `Name <address>` or a bare address. */
export function sender(from: unknown) {
  const s = str(from, 400), m = s.match(/^(.*?)<([^<>\s]+@[^<>\s]+)>\s*$/) ?? s.match(/^()([^<>\s]+@[^<>\s]+)$/)
  return m ? {name: m[1].replace(/["\\]/g, '').trim().slice(0, 120), email: m[2].toLowerCase().slice(0, 160)} : null
}

const standard = buildSeedCatalogVerticals()
/** Sections saved in the database win; the platform's own sections fill the rest until someone publishes into them. */
async function sections(db: Firestore): Promise<CatalogVertical[]> {
  const saved = new Map((await db.collection('catalogVerticals').get()).docs.map(d => [d.id, d.data() as CatalogVertical]))
  return [...standard.filter(s => !saved.has(s.id)), ...saved.values()]
}

const mailRef = (db: Firestore) => db.doc('supplierIntake/mail')
async function failed(db: Firestore, code: string) {
  await mailRef(db).set({lastError: code, lastErrorAt: Date.now()}, {merge: true})
}

/** Stores the facts of one email. The email itself is read once and never saved. */
async function takeMail(db: Firestore, deps: Deps, input: Record<string, unknown>): Promise<Result> {
  const from = sender(input.from), key = str(input.messageId, 300), threadUrl = gmailLink(input.threadUrl)
  if (!from || !key || !threadUrl || typeof input.body !== 'string') return {status: 400}
  const messageId = short(key), message = db.doc('supplierMessages/' + messageId)
  const seen = (await message.get()).data()
  if (seen?.state === 'done') return {status: 200, body: {done: true}}
  const generate = deps.ai()
  if (!generate) { await failed(db, 'no-ai'); return {status: 503} }

  const supplierId = short(from.email), supplierRef = db.doc('suppliers/' + supplierId)
  const [conf, fileRows, knownRows, sectionRows] = await Promise.all([
    mailRef(db).get(), db.collection('supplierFiles').where('messageId', '==', messageId).get(),
    db.collection('supplierDrafts').where('supplierId', '==', supplierId).get(), sections(db),
  ])
  const files: MailFile[] = []
  for (const d of fileRows.docs) files.push({id: d.id, name: d.get('name'), contentType: d.get('contentType'), bytes: await deps.files.read(d.id)})
  const drafts = knownRows.docs.map(d => d.data() as SupplierDraft).sort((a, b) => b.receivedAt - a.receivedAt).slice(0, 60)
  const categories = offerCategories(sectionRows), receivedAt = millis(input.date)
  const skipped = (Array.isArray(input.skipped) ? input.skipped : []).slice(0, 20).map(n => str(n, 160)).filter(Boolean)
  const {parts, unread} = await readable(files)
  let mail: Awaited<ReturnType<typeof parseMail>> | null = null
  try {
    mail = await parseMail(generate, {subject: str(input.subject, 300), from: from.name + ' <' + from.email + '>', body: input.body.slice(0, 60_000)}, parts, categories,
      drafts.map(d => ({id: d.id, title: d.fields.title || d.fields.titleRu, price: d.fields.supplierPrice, currency: d.fields.supplierCurrency, unit: d.fields.unit})))
  } catch (error) {
    console.error('Supplier email was not read', error instanceof Error ? error.name : 'unknown')
    const attempts = (Number(seen?.attempts) || 0) + 1
    await message.set({state: 'waiting', attempts, at: Date.now()})
    await failed(db, 'unread')
    if (attempts < maxAttempts) return {status: 502}
  }

  const kindOf = (f: MailFile): FileKind => {
    const kind = mail?.files[f.id], picture = f.contentType.startsWith('image/')
    return kind === 'photo' && !picture ? 'other' : kind ?? (picture && !mail ? 'photo' : 'other')
  }
  const offers = mail ? mail.offers : [{fields: {...emptyOffer, title: str(input.subject, 160)}, replaces: null}]
  const fresh = offers.filter(o => !o.replaces)
  // Even an image in a single-offer email may be a private contract or a price sheet.
  // An operator must explicitly select the photos permitted for public use.
  await db.runTransaction(async tx => {
    const changed = offers.filter(o => o.replaces).map(o => ({...o, ref: db.doc('supplierDrafts/' + o.replaces)}))
    const [again, supplierRow, ...targets] = await Promise.all([tx.get(message), tx.get(supplierRef), ...changed.map(o => tx.get(o.ref))])
    if (again.get('state') === 'done') return
    const found = mail?.supplier, old = supplierRow.data()
    const keep = (name: string, value = '') => old?.[name] || value
    tx.set(supplierRef, {id: supplierId, email: from.email, company: keep('company', found?.company || from.name || from.email), contactName: keep('contactName', found?.contactName || from.name),
      phone: keep('phone', found?.phone), whatsapp: keep('whatsapp', found?.whatsapp), website: keep('website', found?.website), notes: keep('notes'),
      threadUrl, lastMessageAt: Math.max(receivedAt, old?.lastMessageAt ?? 0), createdAt: old?.createdAt ?? Date.now()})
    fresh.forEach((o, i) => {
      const id = messageId + '_' + i
      const draft: SupplierDraft = {id, destinationId: conf.get('destinationId') || 'phuket', supplierId, threadUrl, receivedAt, revision: 1, status: 'draft',
        fields: o.fields, photos: [], unread: [...unread, ...skipped], parsed: !!mail}
      tx.create(db.doc('supplierDrafts/' + id), draft)
    })
    changed.forEach((o, i) => {
      const now = targets[i].data() as SupplierDraft | undefined, update = now && offerUpdate(now.fields, o.fields)
      if (update) tx.update(o.ref, {update: {...now.update, ...update, threadUrl, receivedAt}, revision: now.revision + 1})
    })
    for (const f of files) tx.update(db.doc('supplierFiles/' + f.id), {supplierId, kind: kindOf(f)})
    tx.set(message, {state: 'done', at: Date.now()})
    tx.set(mailRef(db), {lastError: null, lastOfferAt: Date.now()}, {merge: true})
  })
  return {status: 200, body: {done: true}}
}

async function takeFile(db: Firestore, store: FileStore, req: Request): Promise<Result> {
  const key = str(req.query.message, 300), name = str(req.query.name, 160).replace(/[\u0000-\u001f\u007f/\\]/g, '_'), bytes = req.body
  if (!key || !name || !Buffer.isBuffer(bytes)) return {status: 400}
  const contentType = fileType(name, bytes)
  // Small pictures are signatures and social network icons.
  if (!contentType || (contentType.startsWith('image/') && bytes.length < 20_000)) return {status: 200, body: {skipped: true}}
  const messageId = short(key), id = short(messageId + hash(bytes.toString('base64')))
  const ref = db.doc('supplierFiles/' + id), message = db.doc('supplierMessages/' + messageId)
  const [existing, seen] = await db.getAll(ref, message)
  if (existing.exists) return {status: 200, body: {id}}
  if (seen.get('state') === 'done') return {status: 200, body: {skipped: true}}
  await store.save(id, bytes, contentType)
  return db.runTransaction(async tx => {
    const [again, read] = await Promise.all([tx.get(ref), tx.get(message)])
    if (again.exists) return {status: 200, body: {id}}
    if (read.get('state') === 'done') return {status: 200, body: {skipped: true}}
    tx.create(ref, {id, messageId, supplierId: '', name, contentType, size: bytes.length, kind: 'other', at: Date.now()})
    return {status: 200, body: {id}}
  })
}

async function overview(db: Firestore, deps: Deps, destinationId: string): Promise<Result> {
  const [drafts, suppliers, files, conf, rows] = await Promise.all([
    db.collection('supplierDrafts').where('destinationId', '==', destinationId).get(), db.collection('suppliers').get(), db.collection('supplierFiles').get(), mailRef(db).get(), sections(db)])
  return {status: 200, body: {
    drafts: drafts.docs.map(d => d.data()), suppliers: suppliers.docs.map(d => d.data()),
    files: files.docs.filter(d => d.get('supplierId')).map(d => { const {messageId: _, ...file} = d.data(); return file }),
    sections: rows.map(({id, title, titleRu, subcategories, isActive}) => ({id, title, titleRu: titleRu ?? '', subcategories, isActive})),
    mail: {connected: !!conf.get('tokenHash'), aiReady: !!deps.ai(), lastSeenAt: conf.get('lastSeenAt') ?? null, lastError: conf.get('lastError') ?? null},
  }}
}

const draftAt = (db: Firestore, id: unknown) => validId(id) ? db.doc('supplierDrafts/' + id) : null
const photoOf = (file: {get: (field: string) => unknown}, supplierId: string) =>
  file.get('supplierId') === supplierId && ['image/jpeg', 'image/png', 'image/webp'].includes(String(file.get('contentType'))) &&
  file.get('kind') !== 'contract' && file.get('kind') !== 'price'

async function saveDraft(db: Firestore, body: Record<string, unknown>): Promise<Result> {
  const ref = draftAt(db, body.id)
  if (!ref || !Array.isArray(body.photos) || body.photos.length > 16 || !body.photos.every(validId)) return {status: 400}
  const categories = offerCategories(await sections(db)), photos = [...new Set(body.photos as string[])]
  return db.runTransaction(async tx => {
    const now = (await tx.get(ref)).data() as SupplierDraft | undefined
    if (!now) return {status: 404}
    if (now.revision !== body.revision || now.status !== 'draft') return {status: 409, body: {code: 'stale'}}
    const owned = photos.length ? await tx.getAll(...photos.map(id => db.doc('supplierFiles/' + id))) : []
    if (owned.some(f => !photoOf(f, now.supplierId))) return {status: 400}
    const next = {fields: cleanOffer(body.fields, categories), photos, revision: now.revision + 1}
    tx.update(ref, next)
    return {status: 200, body: {draft: {...now, ...next}}}
  })
}

async function publishDraft(db: Firestore, deps: Deps, uid: string, body: Record<string, unknown>): Promise<Result> {
  const ref = draftAt(db, body.id)
  if (!ref) return {status: 400}
  const now = (await ref.get()).data() as SupplierDraft | undefined
  if (!now) return {status: 404}
  if (now.status === 'published') return {status: 200, body: {listing: now.listing}}
  if (now.revision !== body.revision) return {status: 409, body: {code: 'stale'}}
  const rows = await sections(db), gaps = offerGaps(now.fields, now.photos.length, offerCategories(rows))
  if (gaps.length) return {status: 409, body: {code: 'incomplete', gaps}}
  if (rows.some(s => s.isActive !== true && now.fields.category.startsWith(`offer:${s.id}:`))) return {status: 409, body: {code: 'inactive'}}
  const thbPerUsd = await deps.rate(db)
  if (usd(now.fields, thbPerUsd) <= 0) return {status: 409, body: {code: 'incomplete', gaps: ['guestPrice']}}
  const photos: string[] = []
  const files = await db.getAll(...now.photos.map(id => db.doc('supplierFiles/' + id)))
  if (files.some(f => !photoOf(f, now.supplierId))) return {status: 409, body: {code: 'incomplete', gaps: ['photo']}}
  for (const file of files) photos.push(await deps.files.publish(file.id, file.get('contentType'), uid + '/' + now.id))
  const built = buildListing(now.fields, {id: now.id, destinationId: now.destinationId, uid, thbPerUsd, photos})
  const target = db.doc(built.collection + '/' + built.id), at = FieldValue.serverTimestamp()
  return db.runTransaction(async tx => {
    const section = built.collection === 'catalogOfferings' ? db.doc('catalogVerticals/' + built.doc.verticalId) : null
    const [fresh, saved, taken] = await Promise.all([tx.get(ref), section ? tx.get(section) : null, tx.get(target)])
    if (fresh.get('status') !== 'draft' || fresh.get('revision') !== now.revision || taken.exists) return {status: 409, body: {code: 'stale'}}
    if (section && !saved!.exists) {
      const row = standard.find(s => s.id === section.id)
      if (!row) return {status: 409, body: {code: 'inactive'}}
      tx.create(section, {...row, createdAt: at, updatedAt: at})
    } else if (section && saved!.get('isActive') !== true) return {status: 409, body: {code: 'inactive'}}
    tx.create(target, {...built.doc, createdAt: at, updatedAt: at})
    if (built.unit) tx.create(target.collection('unitTypes').doc(built.unit.id), {...built.unit, createdAt: at, updatedAt: at})
    const listing = {collection: built.collection, id: built.id}
    tx.update(ref, {status: 'published', listing, revision: now.revision + 1})
    tx.create(db.collection('auditLog').doc(), {action: 'supplier_offer_published', collection: built.collection, listingId: built.id, by: uid, at})
    return {status: 200, body: {listing}}
  })
}

/** Applies the supplier's new terms. A published card changes only its price, and only here, by the operator's decision. */
async function applyUpdate(db: Firestore, deps: Deps, uid: string, body: Record<string, unknown>): Promise<Result> {
  const ref = draftAt(db, body.id)
  if (!ref) return {status: 400}
  const thbPerUsd = await deps.rate(db)
  return db.runTransaction(async tx => {
    const now = (await tx.get(ref)).data() as SupplierDraft | undefined
    if (!now) return {status: 404}
    if (now.revision !== body.revision || !now.update) return {status: 409, body: {code: 'stale'}}
    const done = {update: FieldValue.delete(), revision: now.revision + 1}
    if (body.accept !== true) { tx.update(ref, done); return {status: 200} }
    const {threadUrl: _, receivedAt: __, ...change} = now.update
    const fields: OfferFields = cleanOffer({...now.fields, ...change as OfferUpdate, guestPrice: body.guestPrice, guestCurrency: body.guestCurrency})
    if (now.listing) {
      if (!fields.guestPrice) return {status: 409, body: {code: 'incomplete', gaps: ['guestPrice']}}
      const target = db.doc(now.listing.collection + '/' + now.listing.id), row = (await tx.get(target)).data()
      if (!row) return {status: 409, body: {code: 'gone'}}
      const price = usd(fields, thbPerUsd), at = FieldValue.serverTimestamp()
      if (price <= 0) return {status: 400}
      const patch: DocumentData = {updatedAt: at}
      if (now.listing.collection === 'catalogOfferings') Object.assign(patch, {priceAmount: price, pricingUnit: fields.unit || row.pricingUnit})
      else if (now.listing.collection === 'charters') {
        patch.pricePerDay = price
        // A weekly rate the operator set by hand stays; the one derived from the daily price follows it.
        if (Math.abs(row.pricePerWeek - row.pricePerDay * 7) < 0.1) patch.pricePerWeek = Math.round(price * 700) / 100
      } else {
        const units = await tx.get(target.collection('unitTypes').limit(2)), unit = units.docs[0]
        if (units.size !== 1 || fields.unit !== now.fields.unit) return {status: 409, body: {code: 'studio'}}
        const next = homePrice(fields, price)
        const summaries = (row.unitSummaries as DocumentData[]).map(s => s.unitId === unit.id ? {...s, ...next.prices} : s)
        Object.assign(patch, {unitSummaries: summaries, ...channelMinimums(summaries as unknown as Parameters<typeof channelMinimums>[0])})
        tx.update(unit.ref, {...next.prices, ...next.extras, updatedAt: at})
      }
      tx.update(target, patch)
      tx.create(db.collection('auditLog').doc(), {action: 'supplier_price_applied', collection: now.listing.collection, listingId: now.listing.id, by: uid, at})
    }
    tx.update(ref, {...done, fields})
    return {status: 200}
  })
}

async function saveSupplier(db: Firestore, body: Record<string, unknown>): Promise<Result> {
  if (!validId(body.id)) return {status: 400}
  const ref = db.doc('suppliers/' + body.id)
  if (!(await ref.get()).exists) return {status: 404}
  const next = {company: str(body.company, 160), contactName: str(body.contactName, 120), phone: str(body.phone, 60), whatsapp: str(body.whatsapp, 60), website: str(body.website, 200), notes: str(body.notes, 2000)}
  if (!next.company) return {status: 400}
  await ref.update(next)
  return {status: 200}
}

export function registerSupplierOffers(app: Express, deps: Deps) {
  const run = async (res: Response, work: () => Promise<Result>) => {
    try {
      const {status, body} = await work()
      return body ? res.status(status).json(body) : res.sendStatus(status)
    } catch (error) {
      console.error('Supplier offer request failed', error instanceof Error ? error.name : 'unknown')
      return res.sendStatus(503)
    }
  }

  app.use('/api/intake/mail', createRateLimiter({windowMs: 60000, max: () => 120, key: req => 'intake:' + clientIp(req)}), async (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const db = deps.db(), token = (req.headers.authorization || '').replace(/^Bearer /, '')
    if (!db) return res.sendStatus(503)
    try {
      const saved = (await mailRef(db).get()).get('tokenHash')
      if (!token || typeof saved !== 'string' || !timingSafeEqual(Buffer.from(hash(token)), Buffer.from(saved))) return res.sendStatus(401)
      return next()
    } catch { return res.sendStatus(503) }
  })
  /** The script asks which emails are still new, so the server alone decides what has been read. */
  app.post('/api/intake/mail/check', (req, res) => run(res, async () => {
    const db = deps.db()!, ids = req.body?.ids
    if (!Array.isArray(ids) || ids.length > 200 || !ids.every(id => typeof id === 'string' && id.length <= 300)) return {status: 400}
    await mailRef(db).set({lastSeenAt: Date.now()}, {merge: true})
    const rows = ids.length ? await db.getAll(...ids.map(id => db.doc('supplierMessages/' + short(id)))) : []
    return {status: 200, body: {unseen: ids.filter((_, i) => rows[i].get('state') !== 'done')}}
  }))
  app.post('/api/intake/mail/file', express.raw({type: 'application/octet-stream', limit: maxFile}), (req, res) => run(res, async () => {
    try { return await takeFile(deps.db()!, deps.files, req) }
    catch (error) { await failed(deps.db()!, 'storage'); throw error }
  }))
  app.post('/api/intake/mail/offer', (req, res) => run(res, () => takeMail(deps.db()!, deps, req.body ?? {})))

  app.use('/api/admin/offers', createRateLimiter({windowMs: 60000, max: () => 240, key: clientIp}), async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store')
    if (!deps.db()) return res.sendStatus(503)
    try {
      const user = await deps.user(req)
      if (!user) return res.sendStatus(401)
      if (!await deps.admin(user)) return res.sendStatus(403)
      res.locals.uid = user.uid
      return next()
    } catch { return res.sendStatus(503) }
  })
  app.get('/api/admin/offers', (req, res) => run(res, async () => validId(req.query.destination) ? overview(deps.db()!, deps, req.query.destination) : {status: 400}))
  app.get('/api/admin/offers/file/:id', async (req, res) => {
    try {
      const row = validId(req.params.id) ? (await deps.db()!.doc('supplierFiles/' + req.params.id).get()).data() : undefined
      if (!row) return res.sendStatus(404)
      const bytes = await deps.files.read(req.params.id)
      res.set({'Content-Type': row.contentType, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'",
        'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(row.name)})
      return res.send(bytes)
    } catch { return res.sendStatus(503) }
  })
  app.post('/api/admin/offers/:action', (req, res) => run(res, async () => {
    const db = deps.db()!, body = req.body ?? {}, uid = res.locals.uid as string
    switch (req.params.action) {
      case 'connect': {
        if (!validId(body.destination)) return {status: 400}
        const token = randomBytes(32).toString('base64url')
        await mailRef(db).set({tokenHash: hash(token), destinationId: body.destination, connectedBy: uid, connectedAt: Date.now(), lastSeenAt: null, lastError: null})
        return {status: 200, body: {token}}
      }
      case 'disconnect': await mailRef(db).delete(); return {status: 200}
      case 'save': return saveDraft(db, body)
      case 'publish': return publishDraft(db, deps, uid, body)
      case 'update': return applyUpdate(db, deps, uid, body)
      case 'supplier': return saveSupplier(db, body)
      case 'delete': {
        const ref = draftAt(db, body.id)
        if (!ref) return {status: 400}
        return db.runTransaction(async tx => {
          if ((await tx.get(ref)).get('status') !== 'draft') return {status: 409, body: {code: 'stale'}}
          tx.delete(ref)
          return {status: 200}
        })
      }
      default: return {status: 404}
    }
  }))
}
