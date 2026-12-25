import type {Express, Request, Response} from 'express'
import {FieldValue, type Firestore} from 'firebase-admin/firestore'
import {parseHotelCard, publicPlaces} from '../src/domain/hotelCard'
import {resortId} from '../src/domain/resortSearch'
import {clientIp, createRateLimiter} from './security'

type Actor = {uid: string; email?: string}
const validId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,128}$/.test(v)

/** Restaurants, halls and services of a hotel. Browsers never touch `hotelCards` directly. */
export function registerHotelCard(app: Express, deps: {
  db: () => Firestore | null
  user: (req: Request) => Promise<Actor | null>
  admin: (user: Actor) => Promise<boolean>
}) {
  const limit = createRateLimiter({windowMs: 60000, max: () => 240, key: clientIp})
  app.use(['/api/hotels', '/api/admin/hotels'], limit)
  const handle = (run: (db: Firestore, id: string, req: Request, res: Response, uid: string) => Promise<unknown>, admin: boolean) => async (req: Request, res: Response) => {
    res.set('Cache-Control', 'private, no-store')
    const db = deps.db()
    if (!db) return res.sendStatus(503)
    if (!validId(req.params.id)) return res.sendStatus(400)
    try {
      const user = admin ? await deps.user(req) : null
      if (admin && !user) return res.sendStatus(401)
      if (user && !await deps.admin(user)) return res.sendStatus(403)
      return await run(db, req.params.id, req, res, user?.uid ?? '')
    } catch (error) {
      console.error('Hotel card failed', error instanceof Error ? error.name : 'unknown')
      return res.sendStatus(503)
    }
  }
  const fullView = (saved: FirebaseFirestore.DocumentData) => ({places: saved.places, strengths: saved.strengths})
  // The WhatsApp number of the place is for the team only.
  const publicView = (saved: FirebaseFirestore.DocumentData) => ({places: publicPlaces(saved.places), strengths: saved.strengths})

  app.get('/api/hotels/:id/card', handle(async (db, id, _req, res) => {
    const saved = (await db.doc('hotelCards/' + id).get()).data()
    if (!saved) return res.json({card: null})
    // A withdrawn or unchecked hotel shows nothing, even to someone who knows its address.
    if (id !== resortId && (await db.doc('properties/' + id).get()).get('approvalStatus') !== 'approved') return res.json({card: null})
    return res.json({card: publicView(saved)})
  }, false))

  app.get('/api/admin/hotels/:id/card', handle(async (db, id, _req, res) => {
    const saved = (await db.doc('hotelCards/' + id).get()).data()
    return res.json({card: saved ? fullView(saved) : null, version: saved?.version ?? 0})
  }, true))

  app.put('/api/admin/hotels/:id/card', handle(async (db, id, req, res, uid) => {
    const version = req.body?.version
    if (!Number.isInteger(version) || version < 0) return res.sendStatus(400)
    let card: ReturnType<typeof parseHotelCard>
    try { card = parseHotelCard(req.body?.card) }
    catch (error) { return res.status(400).json({code: (error as Error).message}) }
    const status = await db.runTransaction(async tx => {
      const ref = db.doc('hotelCards/' + id)
      const [saved, property] = await Promise.all([tx.get(ref), tx.get(db.doc('properties/' + id))])
      if (id !== resortId && !property.exists) return 404
      // Two open tabs must not silently erase each other's work.
      if ((saved.get('version') ?? 0) !== version) return 409
      const at = FieldValue.serverTimestamp()
      // `listed` lets the catalogue find hotels with places open to everyone.
      tx.set(ref, {...card, listed: card.places.some(p => p.listed), version: version + 1, updatedAt: at, updatedBy: uid})
      tx.create(db.collection('auditLog').doc(), {action: 'hotel_card_saved', listingId: id, places: card.places.length, by: uid, at})
      return 200
    })
    return status === 200 ? res.json({card, version: version + 1}) : res.sendStatus(status)
  }, true))
}
