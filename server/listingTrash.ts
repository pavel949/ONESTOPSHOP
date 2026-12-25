import type {Express, Request} from 'express'
import {createHash} from 'node:crypto'
import {FieldValue, type DocumentData, type DocumentReference, type Firestore, type Transaction} from 'firebase-admin/firestore'
import {clientIp, createRateLimiter} from './security'

/**
 * Copying and removing listings from the operator console.
 * Removing never erases a document: orders, invoices and calendars keep pointing at it. The listing is
 * withdrawn and a server-only marker hides it from the console list until it is restored.
 */
export const listingCollections = ['properties', 'stays', 'investmentProperties', 'charters', 'catalogOfferings', 'serviceProviders'] as const
export type ListingCollection = typeof listingCollections[number]
type Actor = {uid: string; email?: string}
type Result = {status: number; body?: Record<string, unknown>}

const validId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,128}$/.test(v)
const isCollection = (v: unknown): v is ListingCollection => listingCollections.includes(v as ListingCollection)
const marker = (db: Firestore, col: ListingCollection, id: string) => db.doc(`listingTrash/${col}__${id}`)
const withdrawn = (col: ListingCollection) => ({approvalStatus: 'rejected', ...(col === 'serviceProviders' ? {verifiedBadge: false} : {})})

// Every place that can hold an unfinished obligation to a guest or buyer, with its finished states.
const obligations: [collection: string, field: string, finished: string[]][] = [
  ['bookings', 'stayId', ['completed', 'cancelled']],
  ['serviceTickets', 'providerId', ['completed', 'cancelled']],
  ['directOrders', 'listingId', ['completed', 'cancelled']],
  ['slotReservations', 'listingId', ['fulfilled', 'completed', 'cancelled']],
  ['deals', 'projectId', ['closed', 'lost']],
]
async function openOrders(db: Firestore, tx: Transaction, id: string) {
  const rows = await Promise.all(obligations.map(([col, field]) => tx.get(db.collection(col).where(field, '==', id))))
  const open = new Set<string>()
  rows.forEach((snap, i) => snap.docs.forEach(d => {
    // A direct order is mirrored as a booking; count the pair once.
    if (!obligations[i][2].includes(d.get('status') ?? d.get('stage'))) open.add(String(d.get('directOrderId') ?? d.id))
  }))
  return open.size
}

export async function trashListing(db: Firestore, uid: string, col: ListingCollection, id: string): Promise<Result> {
  return db.runTransaction(async tx => {
    const ref = db.doc(col + '/' + id), row = (await tx.get(ref)).data()
    if (!row) return {status: 404}
    const active = await openOrders(db, tx, id)
    if (active) return {status: 409, body: {code: 'active_orders', active}}
    const at = FieldValue.serverTimestamp()
    if (row.approvalStatus !== 'rejected') tx.update(ref, {...withdrawn(col), updatedAt: at})
    tx.set(marker(db, col, id), {collection: col, listingId: id, by: uid, at})
    tx.create(db.collection('auditLog').doc(), {action: 'listing_trashed', collection: col, listingId: id, previousStatus: row.approvalStatus ?? null, by: uid, at})
    return {status: 200, body: {ok: true}}
  })
}

/** The listing comes back withdrawn: putting it on sale again stays a separate decision. */
export async function restoreListing(db: Firestore, uid: string, col: ListingCollection, id: string): Promise<Result> {
  return db.runTransaction(async tx => {
    const ref = marker(db, col, id)
    if (!(await tx.get(ref)).exists) return {status: 404}
    tx.delete(ref)
    tx.create(db.collection('auditLog').doc(), {action: 'listing_restored', collection: col, listingId: id, by: uid, at: FieldValue.serverTimestamp()})
    return {status: 200, body: {ok: true}}
  })
}

// Facts that belong to the original only: its reviews, promotion, channel links, code and verified licence.
const personal = ['propertyCode', 'otaSync', 'featuredPriority', 'legal']
const unitPersonal = ['unitCode', 'saleHeld', 'minRentStayDays']
const omit = (row: DocumentData, keys: string[]) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)))
const suffixed = (title: unknown, tail: string) => String(title ?? '').slice(0, 160 - tail.length) + tail
const prefix = (col: ListingCollection, row: DocumentData) => ({properties: 'prop_', stays: 'stay_', investmentProperties: 'inv_',
  charters: row.category === 'yacht' ? 'ch_yacht_' : 'ch_car_', catalogOfferings: 'off_', serviceProviders: 'prov_'})[col]

/** A withdrawn twin that keeps the supplier, terms and photos. Repeating the same request returns the same copy. */
export async function copyListing(db: Firestore, uid: string, col: ListingCollection, id: string, requestId: string): Promise<Result> {
  const stamp = createHash('sha256').update(JSON.stringify([uid, col, id, requestId])).digest('hex').slice(0, 24)
  return db.runTransaction(async tx => {
    const from = db.doc(col + '/' + id), row = (await tx.get(from)).data()
    if (!row) return {status: 404}
    const copyId = prefix(col, row) + stamp, to = db.doc(col + '/' + copyId)
    if ((await tx.get(to)).exists) return {status: 200, body: {id: copyId}}
    const at = FieldValue.serverTimestamp()
    const units: [DocumentReference, DocumentData][] = []
    const extra: DocumentData = {}
    if (col === 'properties') {
      // A development has buildings, sale units and buyers' deals. Copying it would duplicate real inventory.
      const [types, ...structure] = await Promise.all(['unitTypes', 'units', 'buildings', 'phases']
        .map((name, i) => tx.get(from.collection(name).limit(i ? 1 : 21))))
      if (row.newDevelopmentSpecs || types.size > 20 || structure.some(s => !s.empty) || types.docs.some(d => d.get('offers')?.length)) return {status: 409, body: {code: 'project'}}
      const ids = new Map(types.docs.map((d, i) => [d.id, `unit_${stamp}_${i}`]))
      for (const d of types.docs) units.push([to.collection('unitTypes').doc(ids.get(d.id)!), {...omit(d.data(), unitPersonal),
        id: ids.get(d.id), propertyId: copyId, createdAt: at, updatedAt: at}])
      extra.unitSummaries = (Array.isArray(row.unitSummaries) ? row.unitSummaries : []).filter(u => ids.has(u.unitId))
        .map(u => ({...omit(u, unitPersonal), unitId: ids.get(u.unitId)}))
      // Seasonal prices and policies carry over; dates closed for the original home do not.
      if (row.rateCard) extra.rateCard = {...omit(row.rateCard, ['dateOverrides', 'bookingWindows']),
        ...Object.fromEntries(['bahtRates', 'bookingPolicies'].filter(k => Array.isArray(row.rateCard[k])).map(k => [k, row.rateCard[k]
          .filter((r: DocumentData) => !r.unitId || ids.has(r.unitId)).map((r: DocumentData) => r.unitId ? {...omit(r, ['parentId']), unitId: ids.get(r.unitId),
            ...(ids.has(r.parentId) ? {parentId: ids.get(r.parentId)} : {})} : r)]))}
    }
    const title = col === 'serviceProviders' ? 'name' : 'title'
    if ('rating' in row) extra.rating = 0
    if (row[title + 'Ru']) extra[title + 'Ru'] = suffixed(row[title + 'Ru'], ' (копия)')
    tx.create(to, {...omit(row, personal), ...extra, id: copyId, [title]: suffixed(row[title], ' (copy)'), ...withdrawn(col), createdAt: at, updatedAt: at})
    for (const [ref, data] of units) tx.create(ref, data)
    tx.create(db.collection('auditLog').doc(), {action: 'listing_copied', collection: col, listingId: copyId, sourceId: id, by: uid, at})
    return {status: 200, body: {id: copyId}}
  })
}

export function registerListingTrash(app: Express, deps: {
  db: () => Firestore | null
  user: (req: Request) => Promise<Actor | null>
  admin: (user: Actor) => Promise<boolean>
}) {
  app.use('/api/admin/listings', createRateLimiter({windowMs: 60000, max: () => 60, key: clientIp}))
  const handle = (run: (db: Firestore, uid: string, req: Request) => Promise<Result>) => async (req: Request, res: import('express').Response) => {
    res.set('Cache-Control', 'private, no-store')
    const db = deps.db()
    if (!db) return res.sendStatus(503)
    try {
      const user = await deps.user(req)
      if (!user) return res.sendStatus(401)
      if (!await deps.admin(user)) return res.sendStatus(403)
      const {status, body} = await run(db, user.uid, req)
      return body ? res.status(status).json(body) : res.sendStatus(status)
    } catch (error) {
      console.error('Listing action failed', error instanceof Error ? error.name : 'unknown')
      return res.sendStatus(503)
    }
  }
  app.get('/api/admin/listings/trash', handle(async db => ({status: 200, body: {
    rows: (await db.collection('listingTrash').get()).docs.map(d => ({collection: d.get('collection'), id: d.get('listingId')})),
  }})))
  app.post('/api/admin/listings/:action', handle(async (db, uid, req) => {
    const {collection: col, id, requestId} = req.body ?? {}
    if (!isCollection(col) || !validId(id)) return {status: 400}
    if (req.params.action === 'trash') return trashListing(db, uid, col, id)
    if (req.params.action === 'restore') return restoreListing(db, uid, col, id)
    if (req.params.action === 'copy' && validId(requestId)) return copyListing(db, uid, col, id, requestId)
    return {status: 400}
  }))
}
