import {privateCatalogText} from './catalogValidation'
import type {CatalogVertical, OfferingPricingUnit} from '../types'

/** An offer read from a supplier's email. Every field may be empty until the operator fills it in. */
export type OfferFields = {
  /** `offer:<section>:<subcategory>`, `charter:yacht|car`, `home:rent|resale|new`, or empty when unknown. */
  category: string
  title: string, titleRu: string, area: string
  description: string, descriptionRu: string
  /** What the supplier wrote. Private: guests see only `guestPrice`. */
  supplierPrice: number | null, supplierCurrency: string
  guestPrice: number | null, guestCurrency: 'THB' | 'USD'
  unit: OfferUnit | ''
  /** Commission, payment, season and validity terms. Private. */
  terms: string
  /** Duration for a service, short specification for a car or yacht. */
  details: string
  capacity: number | null
  bedrooms: number | null, bathrooms: number | null, areaSqm: number | null
  propertyClass: string, ownership: string
}
export type OfferUnit = OfferingPricingUnit | 'per_night' | 'total'
export type OfferUpdate = Partial<Pick<OfferFields, 'supplierPrice' | 'supplierCurrency' | 'guestPrice' | 'guestCurrency' | 'unit' | 'terms'>>
export type SupplierDraft = {
  id: string, destinationId: string, supplierId: string, threadUrl: string, receivedAt: number, revision: number
  status: 'draft' | 'published', fields: OfferFields, photos: string[]
  /** Attachments the parser could not read: the operator opens them. */
  unread: string[]
  parsed: boolean
  update?: OfferUpdate & {threadUrl: string, receivedAt: number}
  listing?: {collection: 'catalogOfferings' | 'charters' | 'properties', id: string}
}
export type Supplier = {id: string, email: string, company: string, contactName: string, phone: string, whatsapp: string,
  website: string, notes: string, threadUrl: string, lastMessageAt: number}
export type FileKind = 'photo' | 'contract' | 'price' | 'other'
export type SupplierFile = {id: string, supplierId: string, name: string, contentType: string, size: number, kind: FileKind, at: number}

export const emptyOffer: OfferFields = {category: '', title: '', titleRu: '', area: '', description: '', descriptionRu: '',
  supplierPrice: null, supplierCurrency: '', guestPrice: null, guestCurrency: 'THB', unit: '', terms: '', details: '',
  capacity: null, bedrooms: null, bathrooms: null, areaSqm: null, propertyClass: '', ownership: ''}

export const homeClasses = ['villa', 'condo', 'serviced_apartment', 'townhouse', 'land']
export const ownerships = ['freehold', 'leasehold', 'mixed_quota']
const offeringUnits: OfferUnit[] = ['per_trip', 'per_day', 'per_hour', 'per_person', 'per_visit', 'monthly']

export function unitsFor(category: string): OfferUnit[] {
  if (category === 'home:rent') return ['per_night', 'monthly']
  if (category.startsWith('home:')) return ['total']
  if (category.startsWith('charter:')) return ['per_day']
  return offeringUnits
}

type Section = Pick<CatalogVertical, 'id' | 'subcategories' | 'isActive'>
/** The categories a card can go to right now. Sections come from the live catalogue, so a new one is offered at once. */
/** Switched-off sections stay: a draft may wait in one, and publication refuses it until the section is on. */
export function offerCategories(sections: readonly Section[]): string[] {
  return ['home:rent', 'home:resale', 'home:new', 'charter:yacht', 'charter:car',
    ...sections.flatMap(s => (s.subcategories?.length ? s.subcategories : ['Featured']).map(sub => `offer:${s.id}:${sub}`))]
}

export type OfferGap = 'category' | 'title' | 'area' | 'description' | 'guestPrice' | 'unit' | 'details' | 'capacity' | 'propertyClass' |
  'ownership' | 'bedrooms' | 'bathrooms' | 'areaSqm' | 'photo' | 'private'
const whole = (n: number | null, min: number, max: number) => n !== null && Number.isInteger(n) && n >= min && n <= max

/** What still stands between a draft and the guest. An empty list means the card can be published. */
export function offerGaps(f: OfferFields, photos: number, categories?: readonly string[]): OfferGap[] {
  const home = f.category.startsWith('home:'), land = f.propertyClass === 'land'
  const missing: [OfferGap, boolean][] = [
    ['category', !f.category || !!categories && !categories.includes(f.category)],
    ['title', f.title.trim().length < 2],
    ['area', !f.area.trim()],
    ['description', !f.description.trim()],
    ['guestPrice', !(f.guestPrice && f.guestPrice > 0)],
    ['unit', !f.unit || !unitsFor(f.category).includes(f.unit)],
    ['details', !home && !f.details.trim()],
    ['capacity', (!home || f.category === 'home:rent') && !whole(f.capacity, 1, home || f.category.startsWith('charter:') ? 200 : 500)],
    ['propertyClass', home && !homeClasses.includes(f.propertyClass)],
    ['ownership', home && f.category !== 'home:rent' && !ownerships.includes(f.ownership)],
    ['bedrooms', home && !land && !whole(f.bedrooms, 0, 100)],
    ['bathrooms', home && !land && !whole(f.bathrooms, 0, 100)],
    ['areaSqm', home && !(f.areaSqm && f.areaSqm >= 1)],
    ['photo', !photos],
    ['private', [f.title, f.titleRu, f.area, f.description, f.descriptionRu, f.details].some(s => privateCatalogText(s) ||
      /(?:\b(?:commission|net price|net rate|supplier price|partner rate)\b|комисси[яиюей]|нетто[- ](?:цена|тариф)|цена поставщика)/iu.test(s))],
  ]
  return missing.filter(([, gap]) => gap).map(([key]) => key)
}

const limits = {title: 160, titleRu: 160, area: 80, description: 2000, descriptionRu: 2000, terms: 3000} as const
const text = (v: unknown, max: number) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : ''
const amount = (v: unknown, max: number) => {
  const n = typeof v === 'string' && v.trim() ? Number(v.replace(/[\s,]/g, '')) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : null
}
const some = (v: number | null) => v || null

/** Accepts anything, returns only known fields within the limits of the listing rules. */
export function cleanOffer(input: unknown, categories?: readonly string[]): OfferFields {
  const v = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  const category = text(v.category, 200)
  const known = !categories || categories.includes(category) ? category : ''
  const unit = text(v.unit, 20) as OfferUnit
  const pick = (list: readonly string[], x: unknown) => list.includes(x as string) ? x as string : ''
  return {
    category: known,
    title: text(v.title, limits.title), titleRu: text(v.titleRu, limits.titleRu), area: text(v.area, limits.area),
    description: text(v.description, limits.description), descriptionRu: text(v.descriptionRu, limits.descriptionRu),
    supplierPrice: some(amount(v.supplierPrice, 1e11)), supplierCurrency: /^[A-Z]{3}$/.test(text(v.supplierCurrency, 3)) ? text(v.supplierCurrency, 3) : '',
    guestPrice: some(amount(v.guestPrice, 2e10)), guestCurrency: v.guestCurrency === 'USD' ? 'USD' : 'THB',
    unit: (known ? unitsFor(known) : [...offeringUnits, 'per_night', 'total'] as OfferUnit[]).includes(unit) ? unit : '',
    terms: text(v.terms, limits.terms), details: text(v.details, known.startsWith('charter:') ? 200 : 60),
    capacity: some(amount(v.capacity, 500)), bedrooms: amount(v.bedrooms, 100), bathrooms: amount(v.bathrooms, 100), areaSqm: some(amount(v.areaSqm, 500000)),
    propertyClass: pick(homeClasses, v.propertyClass), ownership: pick(ownerships, v.ownership),
  }
}

/** A parsed offer. A guest price is filled only when the supplier states it is the public one. */
export function parsedOffer(input: unknown, categories: readonly string[]): OfferFields {
  const f = cleanOffer({...input as object, guestPrice: null}, categories)
  const currency = f.supplierCurrency
  const open = (input as {priceBasis?: unknown})?.priceBasis === 'retail' && f.supplierPrice !== null && (currency === 'THB' || currency === 'USD')
  return {...f, guestCurrency: currency === 'USD' ? 'USD' : 'THB', guestPrice: open ? f.supplierPrice : null}
}

/** Only commercial terms: a rewritten description must never replace the operator's edits. */
export function offerUpdate(now: OfferFields, next: OfferFields): OfferUpdate | null {
  const out: OfferUpdate = {}
  if (next.supplierPrice !== null && (next.supplierPrice !== now.supplierPrice || next.supplierCurrency && next.supplierCurrency !== now.supplierCurrency)) {
    out.supplierPrice = next.supplierPrice
    if (next.supplierCurrency) out.supplierCurrency = next.supplierCurrency
    if (next.guestPrice !== null) { out.guestPrice = next.guestPrice; out.guestCurrency = next.guestCurrency }
  }
  if (next.unit && next.unit !== now.unit && unitsFor(now.category).includes(next.unit)) out.unit = next.unit
  if (next.terms && next.terms !== now.terms) out.terms = next.terms
  return Object.keys(out).length ? out : null
}
