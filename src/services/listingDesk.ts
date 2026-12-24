import {doc, runTransaction, serverTimestamp, type Firestore, type Timestamp} from 'firebase/firestore'
import {authHeaders} from './ledgerClient'
import {nextRate} from './supplierPublication'
import {isListingPhoto} from '../domain/propertyStudio'
import type {ListingCollection, ListingRow} from '../domain/listingDesk'

type Saved = Record<string, unknown> & {updatedAt?: Timestamp}

/** Runs one change against exactly the version the operator is looking at. Rules authorise the write. */
async function change(db: Firestore, row: ListingRow, build: (saved: Saved, tx: Parameters<Parameters<typeof runTransaction>[1]>[0]) => Promise<Record<string, unknown>>) {
  const ref = doc(db, row.collection, row.id)
  await runTransaction(db, async tx => {
    const saved = (await tx.get(ref)).data() as Saved | undefined
    const seen = (row.doc as {updatedAt?: Timestamp}).updatedAt
    if (!saved || saved.approvalStatus !== row.status || saved.ownerId !== row.ownerId ||
        (seen ? !saved.updatedAt?.isEqual(seen) : saved.updatedAt !== undefined)) throw Error('stale')
    tx.update(ref, {...await build(saved, tx), updatedAt: serverTimestamp()})
  })
}

export function setListingLive(db: Firestore, row: ListingRow, live: boolean) {
  return change(db, row, async (saved, tx) => {
    if (live === (saved.approvalStatus === 'approved')) throw Error('stale')
    if (live && row.collection === 'catalogOfferings') {
      const category = await tx.get(doc(db, 'catalogVerticals', String(saved.verticalId)))
      if (category.get('isActive') !== true) throw Error('inactive')
    }
    return {approvalStatus: live ? 'approved' : 'rejected', ...(row.collection === 'serviceProviders' ? {verifiedBadge: live} : {})}
  })
}

/** Field names and limits follow the repository rules of each collection. Homes are edited in the property studio. */
export type EditField = {key: string, kind: 'title' | 'titleRu' | 'text' | 'textRu' | 'price' | 'photo', max: number, label: string}
const text = (title: string, long: number, ru: boolean): EditField[] => [
  {key: title, kind: 'title', max: 160, label: 'title'},
  ...(ru ? [{key: title + 'Ru', kind: 'titleRu' as const, max: 160, label: 'titleRu'}] : []),
  {key: 'description', kind: 'text', max: long, label: 'description'},
  ...(ru ? [{key: 'descriptionRu', kind: 'textRu' as const, max: long, label: 'descriptionRu'}] : []),
]
const photo: EditField = {key: 'image', kind: 'photo', max: 500, label: 'image'}
const price = (key: string, max: number, label = key): EditField => ({key, kind: 'price', max, label})
export const editFields: Record<Exclude<ListingCollection, 'properties'>, EditField[]> = {
  stays: [...text('title', 2000, false), price('pricePerNight', 100000), price('pricePerMonth', 1000000), photo],
  investmentProperties: [...text('title', 2000, false), price('purchasePrice', 100000000), photo],
  charters: [...text('title', 2000, true), price('pricePerDay', 250000), price('pricePerWeek', 2000000), photo],
  catalogOfferings: [...text('title', 2000, true), price('priceAmount', 1000000), photo],
  serviceProviders: [...text('name', 1500, true), price('priceAmount', 100000), photo],
}

/** Only fields the operator changed are checked and written, so an old record is never blocked by an untouched field. */
export function editListing(db: Firestore, row: ListingRow, values: Record<string, string>) {
  if (row.collection === 'properties') throw Error('invalid')
  const fields = editFields[row.collection]
  return change(db, row, async saved => {
    const patch: Record<string, unknown> = {}
    for (const {key, kind, max} of fields) {
      if (!(key in values)) continue
      const value = values[key].trim()
      if (value === String(saved[key] ?? '')) continue
      if (kind === 'price') {
        const amount = Number(value)
        if (!Number.isSafeInteger(amount) || amount < 1 || amount > max) throw Error('invalid:' + key)
        patch[key] = amount
        if (row.collection === 'serviceProviders') patch.priceRate = nextRate(String(saved.priceRate), amount)
      } else {
        if (value.length > max || (kind === 'title' && value.length < 2) || (kind === 'text' && !value) ||
            (kind === 'photo' && !isListingPhoto(value))) throw Error('invalid:' + key)
        patch[key] = value
      }
    }
    if (!Object.keys(patch).length) throw Error('unchanged')
    return patch
  })
}

async function call(path: string, body?: object) {
  const res = await fetch('/api/admin/listings/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {...await authHeaders(), ...(body ? {'Content-Type': 'application/json'} : {})},
    ...(body ? {body: JSON.stringify(body)} : {}),
  })
  const data = await res.json().catch(() => ({})) as {code?: string, active?: number, id?: string, rows?: {collection: string, id: string}[]}
  if (!res.ok) throw Object.assign(Error(data.code ?? 'http-' + res.status), {active: data.active})
  return data
}
const target = (row: ListingRow) => ({collection: row.collection, id: row.id})
export const listingTrash = async () => (await call('trash')).rows ?? []
export const trashListing = (row: ListingRow) => call('trash', target(row))
export const restoreListing = (row: ListingRow) => call('restore', target(row))
export const copyListing = (row: ListingRow, requestId: string) => call('copy', {...target(row), requestId})
