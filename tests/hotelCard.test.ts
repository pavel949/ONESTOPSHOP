import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createElement as h} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {defaultHotelCard, isHotel, newPlace, parseHotelCard, propertyFacts, strengthOptions, strengthsOf, suggestedKinds, type HotelCard} from '../src/domain/hotelCard'
import {HotelPlaces, HotelStrengths} from '../src/components/HotelSections'
import {LanguageProvider} from '../src/i18n'

const hall = {...newPlace('ballroom', 'hall'), name: 'Большой зал', nameEn: 'Ballroom', areaSqm: 320, seats: {theatre: 250, banquet: 180}}
const gym = {...newPlace('gym', 'gym'), name: 'Спортзал', hours: '7:00–22:00'}
const card = (places: HotelCard['places'], strengths: string[] = []): HotelCard => ({places, strengths})
const fails = (raw: unknown, code: string) => assert.throws(() => parseHotelCard(raw), (e: Error) => e.message === code)

test('a card survives its own check, and each mistake names the place', () => {
  assert.deepEqual(parseHotelCard(card([hall, gym], ['place:ballroom'])), card([hall, gym], ['place:ballroom']))
  fails(null, 'card')
  fails(card([hall, hall]), 'place:1')
  fails(card([gym, {...hall, name: '', nameEn: ' '}]), 'name:1')
  fails(card([{...hall, action: 'table'}]), 'action:0')
  fails(card([{...hall, seats: {theatre: 1.5}}]), 'seats:0')
  fails(card([{...hall, areaSqm: -1}]), 'area:0')
  for (const photo of ['javascript:alert(1)', 'http://x.test/a.jpg', '/etc/passwd', '//evil.test/a.jpg']) fails(card([{...gym, photo}]), 'photo:0')
  fails(card([gym], ['fact:a', 'fact:b', 'fact:c', 'fact:d']), 'strengths')
})
test('unknown fields are dropped and only halls keep capacity', () => {
  const [saved] = parseHotelCard(card([{...gym, seats: {theatre: 9}, areaSqm: 5, ownerPhone: 'x'} as never])).places
  assert.deepEqual([saved.seats, saved.areaSqm, 'ownerPhone' in saved], [{}, null, false])
})
test('a strength lives only as long as its fact', () => {
  assert.deepEqual(parseHotelCard(card([gym], ['place:ballroom', 'place:gym'])).strengths, ['place:gym'])
  const facts = propertyFacts('hotel', ['Swimming pool'])
  assert.deepEqual(strengthsOf(card([hall], ['place:ballroom', 'fact:pool', 'fact:beach']), facts).map(f => f.ru), ['Большой зал, до 250 человек', 'Бассейн'])
  assert.deepEqual(strengthOptions(card([gym]), propertyFacts('hotel', ['Gym'])).map(f => f.id), ['place:gym'])
})
test('amenities without a place are suggested, a private pool is not a hotel pool', () => {
  assert.deepEqual(suggestedKinds(['Private pool', 'Gym', 'Restaurant'], [gym]), ['restaurant'])
})
test('hotels and resorts use the hotel page, homes do not', () => {
  assert.ok(isHotel({listingScope: 'hotel'}) && isHotel({listingScope: 'full_resort'}) && isHotel({propertyClass: 'resort'}))
  assert.ok(!isHotel({propertyClass: 'condo'}) && !isHotel({listingScope: 'single_unit_in_project', propertyClass: 'hotel'}))
})
test('the resort default is valid and every strength resolves', () => {
  const id = 'layantara-villa-resort', saved = parseHotelCard(defaultHotelCard(id))
  assert.equal(strengthsOf(saved, propertyFacts(id)).length, 3)
  assert.deepEqual(defaultHotelCard('other'), card([]))
})
test('guests see what is filled and nothing else', () => {
  const page = (c: HotelCard) => renderToStaticMarkup(h(LanguageProvider, null, h(HotelStrengths, {card: c, facts: []}), h(HotelPlaces, {card: c, hotel: 'Hotel'})))
  assert.equal(page(card([])), '')
  const full = page(card([hall, gym]))
  assert.match(full, /id="hotel-events"/); assert.match(full, /250/); assert.match(full, /id="hotel-places"/); assert.match(full, /7:00–22:00/)
  assert.doesNotMatch(page(card([gym])), /hotel-events/)
  assert.doesNotMatch(page(card([hall])), /hotel-places/)
})
