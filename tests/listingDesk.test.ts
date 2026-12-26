import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync} from 'node:fs'
import {deskGaps, filterListings, listingLink, listingRows, requestsOf} from '../src/domain/listingDesk'
import {siteListings} from '../src/domain/siteListings'
import {showcase, type Placements} from '../src/domain/projectShowcase'
import {homes} from '../src/data/bangGuide'
import {managed} from '../src/domain/configuredHomes'
import {managedResales} from '../src/domain/managedResales'
import {applySiteEdits, siteCard} from '../src/domain/siteCards'
import {isEditableCardId} from '../src/domain/offerEdits'
import {residenceOffers} from '../src/domain/residenceOffers'
import {portfolioSales} from '../src/data/managedPortfolio'
import {findCards} from '../src/data/bangGuide'
import {trips} from '../src/data/phuketTrips'
import {phuketServices} from '../src/data/phuketServices'

const base = {destinationId: 'phuket', ownerId: 'o', area: 'Kata', approvalStatus: 'approved', image: 'https://x.test/a.jpg'}
const sources = (extra: object = {}) => ({
  properties: [{...base, id: 'home', title: 'Sea Home', propertyCode: 'SH1', dealModes: ['rent_short', 'buy_resale'], minPricePerNight: 100, minPricePerMonth: 0, minSalePrice: 5000}],
  stays: [], investmentProperties: [],
  charters: [{...base, id: 'boat', title: 'Boat', titleRu: 'Катер', category: 'yacht', pricePerDay: 900}],
  catalogOfferings: [{...base, id: 'tour', title: 'Tour', verticalId: 'tours', priceAmount: 0, image: ''}],
  serviceProviders: [{...base, id: 'clean', name: 'Clean', nameRu: 'Уборка', priceAmount: 50, approvalStatus: 'pending'}, {...base, id: 'far', name: 'Far', destinationId: 'bali'}],
  ...extra,
}) as unknown as Parameters<typeof listingRows>[0]
const verticals = [{id: 'tours', group: 'experiences'}] as Parameters<typeof listingRows>[2]

test('one list covers every listing of the destination, waiting ones first', () => {
  const rows = listingRows(sources(), 'phuket', verticals, new Set())
  assert.deepEqual(rows.map(r => r.id).sort(), ['boat', 'clean', 'home', 'tour'])
  assert.equal(rows[0].id, 'clean')
  const by = Object.fromEntries(rows.map(r => [r.id, r]))
  assert.deepEqual(by.home.groups, ['rent', 'sale'])
  assert.deepEqual(by.home.prices, [[100, 'night'], [5000, 'sale']])
  assert.deepEqual(by.boat.groups, ['experiences'])
  assert.deepEqual(by.tour.gaps, ['photo', 'price', 'russian'])
  assert.deepEqual(by.home.gaps, [])
})
test('removed listings stay out of the working list, and a stale marker never hides a listing on sale', () => {
  const off = sources({charters: [{...base, id: 'boat', title: 'Boat', category: 'yacht', pricePerDay: 900, approvalStatus: 'rejected'}]})
  const rows = listingRows(off, 'phuket', verticals, new Set(['charters/boat', 'properties/home']))
  const all = {text: '', group: '', state: ''} as const
  assert.ok(!filterListings(rows, all, () => '').some(r => r.id === 'boat'))
  assert.deepEqual(filterListings(rows, {...all, state: 'trash'}, () => '').map(r => r.id), ['boat'])
  assert.equal(rows.find(r => r.id === 'home')?.state, 'live')
})
test('search reads names, codes and suppliers; a shared link opens the right page', () => {
  const rows = listingRows(sources(), 'phuket', verticals, new Set())
  const find = (text: string) => filterListings(rows, {text, group: '', state: ''}, r => r.id === 'boat' ? 'Andaman Co' : '').map(r => r.id)
  assert.deepEqual(find('катер'), ['boat'])
  assert.deepEqual(find('sh1 kata'), ['home'])
  assert.deepEqual(find('andaman'), ['boat'])
  const link = (id: string) => new URL(listingLink(rows.find(r => r.id === id)!, 'https://site.test')).search
  assert.equal(link('home'), '?tab=stays&project=home&dest=phuket')
  assert.equal(link('boat'), '?tab=experiences&q=Boat&dest=phuket')
})

const projects = (config: Placements = {}, stored: unknown[] = []) => showcase('phuket', stored as Parameters<typeof showcase>[1], () => undefined, config)
test('an empty database still leaves the offers guests see on the site in the operator list', () => {
  const rows = siteListings('phuket', projects(), {})
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length)
  const ids = new Set(rows.map(r => r.id))
  for (const x of [...homes, ...managed, ...managedResales, ...trips, ...phuketServices]) assert.ok(ids.has(x.id), x.id)
  for (const r of rows) {
    assert.ok(r.title && r.groups.length, r.id)
    if (r.image.startsWith('/')) assert.ok(existsSync('public' + r.image), r.image)
  }
  assert.deepEqual(siteListings('bali', [], {}), [])
  assert.equal(new URL(listingLink(rows.find(r => r.id === managed[0].id)!, 'https://site.test')).searchParams.get('apt'), managed[0].id)
})
test('hidden cards, withdrawn resales and unlisted projects read as withdrawn; a stored project is not listed twice', () => {
  const sale = managedResales.find(s => !managed.some(u => u.id === s.id))!, home = homes.find(h => h.id !== sale.project)!
  const rows = siteListings('phuket', projects({[sale.project]: {withdrawnResales: [sale.id]}, [home.id]: {directory: false}}), {[trips[0].id]: {hidden: true, titleEn: 'Renamed'}})
  const by = (id: string) => rows.find(r => r.id === id)
  assert.deepEqual([by(sale.id)?.state, by(home.id)?.state, by(trips[0].id)?.state, by(trips[0].id)?.title], ['off', 'off', 'off', 'Renamed'])
  const stored = {...base, id: home.id, title: home.name, dealModes: ['buy_new'], unitSummaries: []}
  assert.ok(!siteListings('phuket', projects({}, [stored]), {}).some(r => r.id === home.id))
})

test('one stored edit reaches every page that reads the card, and removing it restores the original', () => {
  const sale = managedResales[0], home = sale.home, venue = findCards('dining')[0]
  const before = [home.name, home.images[0], sale.salePriceTHB]
  const saleCount = residenceOffers(home.id).sale
  applySiteEdits({['site_' + home.id]: {titleEn: 'New Project Name', image: 'https://x.test/n.jpg'}, ['site_' + venue.id]: {hidden: true}, ['sale_' + sale.id]: {priceThb: 6100000}})
  const row = projects().find(p => p.id === home.id)!
  assert.deepEqual([row.title, row.image], ['New Project Name', 'https://x.test/n.jpg'])
  assert.equal(managed.find(u => u.project === home.id)?.item.name ?? 'New Project Name', 'New Project Name')
  assert.ok(findCards('homes', 'new project name').some(c => c.id === home.id))
  assert.deepEqual([managedResales[0].salePriceTHB, portfolioSales.find(s => s.id === sale.id)?.salePriceTHB], [6100000, 6100000])
  assert.ok(!findCards('dining').some(c => c.id === venue.id))
  const rows = siteListings('phuket', projects(), {})
  assert.equal(rows.find(r => r.id === venue.id)?.state, 'off')
  assert.equal(rows.find(r => r.saleId === 'sale_' + sale.id)?.priceThb, 6100000)
  assert.equal(residenceOffers(home.id).sale, saleCount)
  applySiteEdits({})
  assert.deepEqual([home.name, home.images[0], sale.salePriceTHB], before)
  assert.ok(findCards('dining').some(c => c.id === venue.id))
})
test('every site row can be edited, and its stored key is one the database accepts', () => {
  for (const r of siteListings('phuket', projects(), {})) {
    assert.ok(r.editId || r.saleId || r.calendar, r.id)
    for (const id of [r.editId, r.saleId]) if (id) assert.ok(siteCard(id) && isEditableCardId(id), id)
  }
})

test('a published project record wins over the card that ships with the site', () => {
  const p = {id: 'prop_1', destinationId: 'phuket', approvalStatus: 'approved', listingScope: 'full_resort', title: 'Stored name', area: 'Kamala',
    propertyClass: 'villa', dealModes: [], unitSummaries: [], galleryImages: ['https://x.test/p.jpg'], developerOrBrand: 'Stored developer'} as never
  const row = showcase('phuket', [p], id => id === 'capri-residence-bang-tao' ? {propertyId: 'prop_1', completed: false} : undefined, {}).find(r => r.key === 'prop_1')!
  assert.deepEqual([row.title, row.area, row.image, row.developer, row.villas], ['Stored name', 'Kamala', 'https://x.test/p.jpg', 'Stored developer', true])
  assert.deepEqual(projects().filter(r => r.villas).map(r => r.id), ['layantara-villa-resort'])
})

test('missing data counts the supplier account and the managed calendar, and judges nothing it could not read', () => {
  const home = listingRows(sources(), 'phuket', verticals, new Set()).find(r => r.id === 'home')!
  assert.deepEqual(deskGaps(home, {supplier: 'Andaman Co', today: '2026-01-01'}), [])
  assert.deepEqual(deskGaps(home, {today: '2026-01-01'}), ['agreement'])
  const flat = siteListings('phuket', projects(), {}).find(r => r.unit)!
  const gaps = (stock?: object) => deskGaps(flat, {stock: stock as never, today: '2026-01-01'})
  assert.deepEqual(gaps(), [])
  assert.deepEqual(gaps({}), ['price', 'calendar'])
  assert.deepEqual(gaps({[flat.id]: {monthly: 2080000, blocks: [{from: '2026-02-01', until: '2026-03-01', value: 1}]}}), [])
  const rows = [{...home, gaps: ['agreement' as const]}, {...home, id: 'full', gaps: []}]
  assert.deepEqual(filterListings(rows, {text: '', group: '', state: 'gaps'}, () => '').map(r => r.id), ['home'])
})
test('a listing shows its own requests, open ones first', () => {
  const home = listingRows(sources(), 'phuket', verticals, new Set()).find(r => r.id === 'home')!
  const got = requestsOf(home, {
    enquiries: [{id: 'e1', propertyId: 'home', clientName: 'A', status: 'closed'}, {id: 'e2', propertyId: 'other', clientName: 'B', status: 'new'}],
    bookings: [{id: 'b1', stayId: 'home', clientName: 'C', status: 'pending', checkInDate: '2026-02-01'}],
    inquiries: [{id: 'i1', propertyId: 'home', clientName: 'D', status: 'new'}],
  })
  assert.deepEqual(got.map(r => [r.id, r.kind, r.open]), [['b1', 'booking', true], ['i1', 'purchase', true], ['e1', 'enquiry', false]])
})
