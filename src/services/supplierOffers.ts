import {authHeaders} from './ledgerClient'
import type {OfferFields, OfferGap, Supplier, SupplierDraft, SupplierFile} from '../domain/supplierOffer'

export type OfferSection = {id: string, title: string, titleRu: string, subcategories: string[], isActive: boolean}
export type OfferDesk = {drafts: SupplierDraft[], suppliers: Supplier[], files: SupplierFile[], sections: OfferSection[],
  mail: {connected: boolean, aiReady: boolean, lastSeenAt: number | null, lastError: string | null}}
export class OfferError extends Error {
  constructor(public code: string, public gaps: OfferGap[] = []) { super(code) }
}

async function call<T>(path: string, body?: object): Promise<T> {
  const res = await fetch('/api/admin/offers' + path, {
    method: body ? 'POST' : 'GET', cache: 'no-store',
    headers: {...await authHeaders(), ...(body ? {'Content-Type': 'application/json'} : {})},
    ...(body ? {body: JSON.stringify(body)} : {}),
  })
  const data = await res.json().catch(() => ({})) as T & {code?: string, gaps?: OfferGap[]}
  if (!res.ok) throw new OfferError(data.code ?? 'http-' + res.status, data.gaps)
  return data
}
type Version = Pick<SupplierDraft, 'id' | 'revision'>
const at = ({id, revision}: Version) => ({id, revision})
export const loadOffers = (destination: string) => call<OfferDesk>('?destination=' + encodeURIComponent(destination))
export const connectMail = (destination: string) => call<{token: string}>('/connect', {destination})
export const disconnectMail = () => call('/disconnect', {})
export const saveOffer = (draft: Version, fields: OfferFields, photos: string[]) => call<{draft: SupplierDraft}>('/save', {...at(draft), fields, photos})
export const publishOffer = (draft: Version) => call<{listing: SupplierDraft['listing']}>('/publish', at(draft))
export const answerUpdate = (draft: Version, accept: boolean, price?: Pick<OfferFields, 'guestPrice' | 'guestCurrency'>) => call('/update', {...at(draft), accept, ...price})
export const deleteOffer = (id: string) => call('/delete', {id})
export const saveSupplier = (row: Supplier) => call('/supplier', row)

/** Supplier files are private, so they are fetched with the operator's sign-in instead of a link. */
export async function supplierFile(id: string): Promise<Blob> {
  const res = await fetch('/api/admin/offers/file/' + id, {headers: await authHeaders()})
  if (!res.ok) throw new OfferError('http-' + res.status)
  return res.blob()
}
