import test from 'node:test'
import assert from 'node:assert/strict'
import {bridgeVisits, journeySide, rentToBuy, type JourneyRecord} from '../src/domain/rentToBuy'

const day = 86400000, now = 1000 * day
const row = (source: JourneyRecord['source'], ago: number, extra: Partial<JourneyRecord>): JourneyRecord => ({source, at: now - ago * day, ...extra})

test('a buyer who stayed first is found by account or by phone, even when the stay is older than the period', () => {
  const result = rentToBuy([
    // Stayed with an account long ago, asks to buy as a guest with the same phone typed differently.
    row('bookings', 200, {userId: 'anna', verticalKey: 'short_term_rental', status: 'completed'}),
    row('enquiries', 199, {userId: 'anna', clientPhone: '+66 95 000 11 22', enquiryType: 'booking_inquiry'}),
    row('enquiries', 5, {userId: 'guest_a', clientPhone: '095 000 1122', enquiryType: 'purchase_inquiry'}),
    row('deals', 4, {userId: 'guest_a', stage: 'closed'}),
    // Bought first, stayed later: not a renter who became a buyer.
    row('investmentInquiries', 10, {userId: 'boris'}),
    row('bookings', 2, {userId: 'boris', status: 'pending'}),
    // Only stays.
    row('enquiries', 3, {userId: 'vera', enquiryType: 'property_question', checkInDate: '2030-01-01'}),
  ], now - 30 * day)
  assert.deepEqual(result, {guests: 2, buyers: 2, fromStay: 1, closed: 1, closedFromStay: 1})
})

test('unrelated records, cancelled stays and strangers without contacts do not create a link', () => {
  assert.equal(journeySide(row('bookings', 1, {verticalKey: 'experience_charter'})), undefined)
  assert.equal(journeySide(row('bookings', 1, {status: 'cancelled'})), undefined)
  assert.equal(journeySide(row('enquiries', 1, {enquiryType: 'service_enquiry'})), undefined)
  const result = rentToBuy([
    row('bookings', 9, {userId: 'a', clientPhone: '123'}), row('deals', 1, {userId: 'b', clientPhone: '123'}),
    row('bookings', 9, {}), row('deals', 1, {}),
  ], now - 30 * day)
  assert.deepEqual(result, {guests: 1, buyers: 1, fromStay: 0, closed: 0, closedFromStay: 0})
})

test('the block on a stay page counts once per visit, and a tap needs the block first', () => {
  const ev = (name: string, kind: string, sessionId: string, destination = 'phuket') => ({name, sessionId, props: {kind, destination}})
  assert.deepEqual(bridgeVisits([
    ev('contact_click', 'buy', 'two'), ev('project_view', 'own_here', 'one'), ev('project_view', 'own_here', 'one'),
    ev('contact_click', 'buy', 'one'), ev('project_view', 'own_here', 'two'), ev('project_view', 'own_here', 'three', 'bali'),
  ], 'phuket'), {seen: 2, opened: 1})
})
