import type {BookingRecord, CustomerEnquiry, InvestmentInquiry, ApprovalStatus, CatalogOffering, CatalogVertical, CharterListing, InvestmentProperty, PropertyComplex, ServiceProvider, StayListing} from '../types'
import type {SiteRow} from './siteListings'
import {isListingPhoto} from './propertyStudio'
import {lacksRussian} from './localize'
import {isPriced, stayPrice, type Stock} from './managedStock'

/** One operator list over the six places a listing can be stored. */
export type ListingCollection = 'properties' | 'stays' | 'investmentProperties' | 'charters' | 'catalogOfferings' | 'serviceProviders'
type Docs = {properties: PropertyComplex, stays: StayListing, investmentProperties: InvestmentProperty,
  charters: CharterListing, catalogOfferings: CatalogOffering, serviceProviders: ServiceProvider}
export type ListingDoc = Docs[ListingCollection]
export type ListingGroup = 'rent' | 'sale' | 'services' | 'experiences'
export type ListingState = 'live' | 'review' | 'off' | 'trash'
/** `agreement`: no supplier account stands behind the listing. `calendar`: no busy date was ever entered, so guests see every night as free. */
export type ListingGap = 'photo' | 'russian' | 'price' | 'agreement' | 'calendar'
export type PriceUnit = 'night' | 'month' | 'day' | 'sale' | 'service'
export type ListingRow = {
  key: string, collection: ListingCollection, id: string, doc: ListingDoc, title: string, titleRu: string, area: string,
  ownerId: string, partnerId?: string, status: ApprovalStatus, state: ListingState, groups: ListingGroup[], image: string,
  prices: [amount: number, unit: PriceUnit][], gaps: ListingGap[],
}

/** Database listings and the offers that ship with the site, in one operator list. */
export type DeskRow = ListingRow | SiteRow

const states: Record<ApprovalStatus, ListingState> = {approved: 'live', pending: 'review', rejected: 'off'}
export const listingKey = (collection: string, id: string) => collection + '/' + id

export function listingRows(sources: {[K in ListingCollection]: Docs[K][]}, destinationId: string,
  verticals: Pick<CatalogVertical, 'id' | 'group'>[], trash: ReadonlySet<string>): ListingRow[] {
  const group = new Map(verticals.map(v => [v.id, v.group]))
  const rows = (Object.keys(sources) as ListingCollection[]).flatMap(collection => (sources[collection] as ListingDoc[])
    .filter(doc => doc.destinationId === destinationId).map((doc): ListingRow => {
      const title = 'name' in doc ? doc.name : doc.title
      const titleRu = ('nameRu' in doc && doc.nameRu) || ('titleRu' in doc && doc.titleRu) || ''
      const image = doc.image || ('galleryImages' in doc && doc.galleryImages?.[0]) || ''
      let groups: ListingGroup[] = ['services'], prices: ListingRow['prices'] = []
      if (collection === 'properties') {
        const home = doc as PropertyComplex, modes = home.dealModes ?? []
        groups = [...(modes.some(m => m.startsWith('rent_')) ? ['rent' as const] : []), ...(modes.some(m => m.startsWith('buy_')) ? ['sale' as const] : [])]
        prices = [[home.minPricePerNight, 'night'], [home.minPricePerMonth, 'month'], [home.minSalePrice, 'sale']]
      } else if (collection === 'stays') {
        groups = ['rent']
        prices = [[(doc as StayListing).pricePerNight, 'night'], [(doc as StayListing).pricePerMonth, 'month']]
      } else if (collection === 'investmentProperties') {
        groups = ['sale']
        prices = [[(doc as InvestmentProperty).purchasePrice, 'sale']]
      } else if (collection === 'charters') {
        groups = [(doc as CharterListing).category === 'yacht' ? 'experiences' : 'services']
        prices = [[(doc as CharterListing).pricePerDay, 'day']]
      } else {
        if (collection === 'catalogOfferings')
          groups = ['services', 'mobility'].includes(group.get((doc as CatalogOffering).verticalId) ?? '') ? ['services'] : ['experiences']
        prices = [[(doc as ServiceProvider).priceAmount, 'service']]
      }
      prices = prices.filter(([amount]) => amount > 0)
      const key = listingKey(collection, doc.id)
      return {
        key, collection, id: doc.id, doc, title, titleRu, area: doc.area ?? '', ownerId: doc.ownerId,
        ...('partnerId' in doc && doc.partnerId ? {partnerId: doc.partnerId} : {}),
        status: doc.approvalStatus,
        // A marker left behind by an older removal must not hide a listing that is on sale again.
        state: doc.approvalStatus === 'rejected' && trash.has(key) ? 'trash' : states[doc.approvalStatus] ?? 'off',
        groups, image: isListingPhoto(image) ? image : '', prices,
        gaps: [...(image ? [] : ['photo' as const]), ...(prices.length ? [] : ['price' as const]),
          // Homes, stays and resale records have no field for a Russian title.
          ...(['charters', 'catalogOfferings', 'serviceProviders'].includes(collection) && lacksRussian(title, titleRu) ? ['russian' as const] : [])],
      }
    }))
  const order: ListingState[] = ['review', 'live', 'off', 'trash']
  return rows.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || (a.titleRu || a.title).localeCompare(b.titleRu || b.title, 'ru'))
}

/** What a listing still lacks, counting facts kept outside its own record: the supplier account and the managed calendar. */
export function deskGaps(row: DeskRow, facts: {supplier?: string, stock?: Stock, today: string}): ListingGap[] {
  if (row.collection !== 'site') return facts.supplier ? row.gaps : [...row.gaps, 'agreement']
  if (!row.unit || !facts.stock) return row.gaps
  const unit = facts.stock[row.id]
  return [...row.gaps, ...(isPriced(stayPrice(facts.stock, row.id, facts.today)) ? [] : ['price' as const]),
    ...(unit?.blocks?.length || unit?.external?.length ? [] : ['calendar' as const])]
}

export type ListingFilter = {text: string, group: ListingGroup | '', state: ListingState | 'gaps' | ''}
/** Removed listings appear only in their own view, never among working ones. */
export function filterListings<T extends DeskRow>(rows: T[], {text, group, state}: ListingFilter, supplier: (row: T) => string) {
  const words = text.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter(row => (state === 'gaps' ? row.state !== 'trash' && row.gaps.length > 0 : state ? row.state === state : row.state !== 'trash') && (!group || row.groups.includes(group)) &&
    (!words.length || (hay => words.every(word => hay.includes(word)))(
      [row.title, row.titleRu, row.area, row.id, row.collection !== 'site' && 'propertyCode' in row.doc ? row.doc.propertyCode : '', supplier(row)].join(' ').toLocaleLowerCase())))
}

/** The page a guest opens. Only homes have a page of their own; the rest open the catalogue with the listing found. */
export function listingLink(row: DeskRow, origin: string) {
  const url = new URL('/', origin)
  if (row.collection === 'site') {
    url.search = new URLSearchParams({...row.query, dest: 'phuket'}).toString()
    return url.href
  }
  url.searchParams.set('tab', row.groups[0] === 'sale' ? 'investments' : row.groups[0] === 'rent' ? 'stays' : row.groups[0] ?? 'stays')
  if (row.collection === 'properties') url.searchParams.set('project', row.id)
  else url.searchParams.set('q', row.title.slice(0, 80))
  url.searchParams.set('dest', row.doc.destinationId)
  return url.href
}

export type ListingRequest = {id: string, kind: 'enquiry' | 'booking' | 'purchase', client: string, status: string, open: boolean, dates: string}
/** Everything guests asked about one listing. A project collects the requests of its apartments too. */
export function requestsOf(row: DeskRow, {enquiries, bookings, inquiries}: {
  enquiries: Pick<CustomerEnquiry, 'id' | 'propertyId' | 'propertyCode' | 'serviceId' | 'clientName' | 'status' | 'checkInDate' | 'checkOutDate'>[],
  bookings: Pick<BookingRecord, 'id' | 'stayId' | 'clientName' | 'status' | 'checkInDate'>[],
  inquiries: Pick<InvestmentInquiry, 'id' | 'propertyId' | 'clientName' | 'status'>[],
}): ListingRequest[] {
  const mine = (...ids: (string | undefined)[]) => ids.includes(row.id)
  return [
    ...enquiries.filter(e => mine(e.propertyId, e.propertyCode, e.serviceId)).map((e): ListingRequest => ({id: e.id, kind: 'enquiry', client: e.clientName,
      status: e.status, open: e.status !== 'closed', dates: [e.checkInDate, e.checkOutDate].filter(Boolean).join(' – ')})),
    ...bookings.filter(b => mine(b.stayId)).map((b): ListingRequest => ({id: b.id, kind: 'booking', client: b.clientName,
      status: b.status, open: !['completed', 'cancelled'].includes(b.status), dates: b.checkInDate})),
    ...inquiries.filter(i => mine(i.propertyId)).map((i): ListingRequest => ({id: i.id, kind: 'purchase', client: i.clientName, status: i.status, open: i.status !== 'closed', dates: ''})),
  ].sort((a, b) => Number(b.open) - Number(a.open))
}
