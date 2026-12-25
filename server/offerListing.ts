import type {DocumentData} from 'firebase-admin/firestore'
import {canonicalArea} from '../src/domain/areaNames'
import {channelMinimums, unitPrices} from '../src/domain/listingChannels'
import {unitExtrasFor} from '../src/domain/propertyBodies'
import type {OfferFields} from '../src/domain/supplierOffer'
import type {DealMode} from '../src/types'
import {generateUniquePropertyCode} from '../src/utils/contactRouting'

export type BuiltListing = {collection: 'catalogOfferings' | 'charters' | 'properties', id: string, doc: DocumentData, unit?: DocumentData}

/** Listings keep prices in US dollars. Cents are kept, so a price set in baht reads the same to a guest. */
export const usd = (f: Pick<OfferFields, 'guestPrice' | 'guestCurrency'>, thbPerUsd: number) =>
  Math.round((f.guestPrice ?? 0) / (f.guestCurrency === 'USD' ? 1 : thbPerUsd) * 100) / 100

const modes: Record<string, (unit: string) => DealMode> = {
  'home:rent': unit => unit === 'monthly' ? 'rent_long' : 'rent_short', 'home:resale': () => 'buy_resale', 'home:new': () => 'buy_new',
}
/** The price part of a home, shared by the first publication and a later price change. */
export function homePrice(f: OfferFields, price: number) {
  const dealModes = [modes[f.category](f.unit)]
  const prices = unitPrices(dealModes, {pricePerNight: price, pricePerMonth: price, salePrice: price})
  const extras = unitExtrasFor({unit: {areaSqm: f.areaSqm!, ...prices}, dealModes, propertyClass: f.propertyClass, structure: {phases: [], buildings: []}})
  return {dealModes, prices, extras}
}

/** Builds the record that guests, search and orders read. The caller has checked that nothing is missing. */
export function buildListing(f: OfferFields, at: {id: string, destinationId: string, uid: string, thbPerUsd: number, photos: string[]}): BuiltListing {
  const price = usd(f, at.thbPerUsd), [kind, key, sub] = f.category.split(':')
  const common = {destinationId: at.destinationId, title: f.title, area: canonicalArea(f.area), image: at.photos[0], description: f.description, ownerId: at.uid, approvalStatus: 'approved'}
  const russian = {...(f.titleRu ? {titleRu: f.titleRu} : {}), ...(f.descriptionRu ? {descriptionRu: f.descriptionRu} : {})}
  if (kind === 'offer') {
    const id = 'off_' + at.id
    return {collection: 'catalogOfferings', id, doc: {...common, ...russian, id, verticalId: key, subcategory: sub, pricingUnit: f.unit, priceAmount: price,
      durationLabel: f.details, capacity: f.capacity, highlights: [], customAttributes: {}, managedByInHouseTeam: false}}
  }
  if (kind === 'charter') {
    const id = (key === 'yacht' ? 'ch_yacht_' : 'ch_car_') + at.id
    return {collection: 'charters', id, doc: {...common, ...russian, id, category: key, pricePerDay: price, pricePerWeek: Math.round(price * 700) / 100, capacity: f.capacity, specs: f.details}}
  }
  const id = 'prop_' + at.id, unitId = 'unit_' + at.id
  const {dealModes, prices, extras} = homePrice(f, price)
  const size = {bedrooms: f.bedrooms ?? 0, bathrooms: f.bathrooms ?? 0, areaSqm: f.areaSqm!, ...(f.capacity ? {maxGuests: Math.min(100, f.capacity)} : {})}
  const unit = {name: f.title.slice(0, 120), ...size, viewType: '', ...prices, availableCount: 1}
  return {collection: 'properties', id,
    doc: {...common, id, propertyCode: generateUniquePropertyCode(at.destinationId), listingScope: 'standalone', propertyClass: f.propertyClass, dealModes,
      ownershipType: f.ownership || 'mixed_quota', ...channelMinimums([unit]), occupancyRate: 0, adr: 0, rating: 0, ...size, galleryImages: at.photos, amenities: [],
      unitSummaries: [{unitId, ...unit}], managedByTeam: false},
    unit: {id: unitId, propertyId: id, ownerId: at.uid, ...unit, ...extras, viewType: '—', availabilityStatus: 'available'}}
}
