import {homes, bangGuide} from '../data/bangGuide'
import type {BangCard} from '../data/bangTypes'
import {trips} from '../data/phuketTrips'
import {phuketServices} from '../data/phuketServices'
import {photoFor, photos} from '../data/photos'
import villas from '../data/layantara.json'
import {managed} from './configuredHomes'
import {availableResales, managedResales} from './managedResales'
import {applyOfferEdits, saleEditId, siteEditId, type OfferEdit} from './offerEdits'
import type {ProjectRow} from './projectShowcase'
import type {ListingGap, ListingGroup, ListingState} from './listingDesk'

/** Offers guests see that ship with the site instead of the six database collections. */
export type SiteRow = {
  collection: 'site', key: string, id: string, title: string, titleRu: string, area: string, image: string,
  groups: ListingGroup[], state: ListingState, priceThb: number | null, priceUnit: 'night' | '', gaps: ListingGap[],
  /** Stored edit of this card: texts, photo, price. */
  editId?: string,
  /** Its asking price, kept apart from the rental calendar. */
  saleId?: string,
  /** Rates and dates live in the managed calendar. */
  calendar?: boolean,
  /** One apartment of the managed calendar, priced and booked by its own id. */
  unit?: boolean,
  /** Shown or hidden from the project directory. */
  directory?: boolean,
  /** Query of the page a guest opens. */
  query: Record<string, string>,
}
const resort = 'layantara-villa-resort'
const row = (r: Omit<SiteRow, 'collection' | 'key' | 'gaps'>): SiteRow => ({...r, collection: 'site', key: 'site/' + r.id, gaps: r.image ? [] : ['photo']})

export function siteListings(destination: string, projects: ProjectRow[], edits: Record<string, OfferEdit>): SiteRow[] {
  if (destination !== 'phuket') return []
  const hidden = new Set(projects.filter(p => !p.visible).map(p => p.id))
  const onSale = new Set(availableResales(projects).map(s => s.id))
  const state = (live: boolean): ListingState => live ? 'live' : 'off'
  const card = (tab: 'experiences' | 'services', c: {id: string, ru: string, en: string, price: number | null, image?: string, hidden?: boolean}, photo: string) =>
    row({id: c.id, title: c.en, titleRu: c.ru, area: '', image: c.image ?? (photo && '/demo/' + photo + '.webp'), groups: [tab], state: state(!c.hidden), priceThb: c.price, priceUnit: '', editId: c.id, query: {tab, q: c.en}})
  const place = (tab: 'experiences' | 'services', c: BangCard) =>
    row({id: c.id, title: c.name, titleRu: '', area: c.area ?? 'Bangtao', image: c.images[0] ?? '', groups: [tab], state: state(!c.hidden), priceThb: c.priceTHB ?? null, priceUnit: '', editId: siteEditId(c.id),
      query: tab === 'services' ? {tab, svc: 'flowers', q: c.name} : {tab, exp: 'restaurants'}})
  const layan = homes.find(h => h.id === resort)
  return [
    // A project with its own database record is already a database listing.
    ...projects.filter(p => p.h && !p.p).map(p => row({id: p.id, title: p.title, titleRu: '', area: p.area, image: p.image ?? '',
      groups: [...(p.rent ? ['rent' as const] : []), ...(p.offPlan || !p.rent ? ['sale' as const] : [])], state: state(p.visible), priceThb: null, priceUnit: '',
      editId: siteEditId(p.id), directory: true, query: {tab: p.rent ? 'stays' : 'investments', project: p.id}})),
    ...(layan ? villas.map(v => row({id: resort + ':' + v.id, title: 'Layantara · ' + v.name, titleRu: '', area: layan.area ?? '', image: layan.images[0] ?? '',
      groups: ['rent'], state: state(!hidden.has(resort)), priceThb: Math.min(...Object.values(v.publicNightly)), priceUnit: 'night', calendar: true, query: {tab: 'stays', project: resort}})) : []),
    ...managed.map(u => {
      const sale = managedResales.find(s => s.id === u.id)
      return row({id: u.id, title: [u.item.name, u.label].filter(Boolean).join(' · '), titleRu: '', area: u.item.area ?? 'Bangtao', image: '/bang/apartments/' + u.images[0] + '.webp',
        groups: ['rent', ...(sale && onSale.has(u.id) ? ['sale' as const] : [])], state: 'live', priceThb: sale && onSale.has(u.id) ? sale.salePriceTHB : null, priceUnit: '', calendar: true, unit: true, ...(sale ? {saleId: saleEditId(u.id)} : {}), query: {tab: 'stays', apt: u.id}})
    }),
    ...managedResales.filter(s => !managed.some(u => u.id === s.id)).map(s => row({id: s.id, title: [s.home.name, s.label].filter(Boolean).join(' · '), titleRu: '', area: s.home.area ?? 'Bangtao',
      image: s.images[0] ?? '', groups: ['sale'], state: state(onSale.has(s.id)), priceThb: s.salePriceTHB, priceUnit: '', saleId: saleEditId(s.id), directory: true, query: {tab: 'investments', project: s.project}})),
    ...applyOfferEdits(trips, edits).map(c => card('experiences', c, c.photo)),
    ...applyOfferEdits(phuketServices, edits).map(c => card('services', c, photos[photoFor(c.leaf, c.path[1].id)] ?? '')),
    ...bangGuide.dining.map(c => place('experiences', c)),
    ...bangGuide.flowers.map(c => place('services', c)),
  ]
}
