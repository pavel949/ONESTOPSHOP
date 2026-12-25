import {useEffect, useState} from 'react'
import {defaultHotelCard, type HotelCard} from '../domain/hotelCard'
import {authHeaders} from './ledgerClient'

const url = (id: string, admin = false) => `/api/${admin ? 'admin/' : ''}hotels/${encodeURIComponent(id)}/card`
type Saved = {card: HotelCard | null, version: number}

/** The page opens without waiting: extra sections appear once the saved card arrives. */
export function useHotelCard(id: string, enabled = true): HotelCard {
  const [loaded, set] = useState<{id: string, card: HotelCard}>()
  useEffect(() => {
    if (!enabled) return
    const stop = new AbortController()
    fetch(url(id), {signal: stop.signal}).then(r => r.ok ? r.json() as Promise<Saved> : null)
      .then(saved => { if (saved?.card) set({id, card: saved.card}) }).catch(() => {})
    return () => stop.abort()
  }, [id, enabled])
  return loaded?.id === id ? loaded.card : defaultHotelCard(id)
}
export async function loadHotelCard(id: string): Promise<Saved> {
  const res = await fetch(url(id, true), {headers: await authHeaders()})
  if (!res.ok) throw Error('load')
  return res.json()
}
/** Throws the server's reason: `stale`, a field code such as `name:2`, or `network`. */
export async function saveHotelCard(id: string, card: HotelCard, version: number): Promise<Saved> {
  const res = await fetch(url(id, true), {method: 'PUT', headers: {...await authHeaders(), 'Content-Type': 'application/json'}, body: JSON.stringify({card, version})})
  if (res.status === 409) throw Error('stale')
  if (!res.ok) throw Error((await res.json().catch(() => null))?.code ?? 'network')
  return res.json()
}
