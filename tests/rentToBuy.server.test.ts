import {test, after} from 'node:test'
import assert from 'node:assert/strict'
import {deleteApp, initializeApp} from 'firebase-admin/app'
import {getFirestore, Timestamp} from 'firebase-admin/firestore'
import {marketSnapshot} from '../server/marketSignals'

assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
const app = initializeApp({projectId: 'demo-rent-to-buy'}, 'rent-to-buy')
const db = getFirestore(app)
after(() => deleteApp(app))

test('the owner report links a past stay with a new purchase and keeps purchases out of marketplace orders', async () => {
  const ago = (days: number) => Timestamp.fromMillis(Date.now() - days * 86400000)
  const put = (path: string, data: object) => db.doc(path).set({destinationId: 'phuket', ...data})
  await Promise.all([
    // A calendar copy of a direct order is not counted as a separate order, but the guest did stay.
    put('bookings/b1', {userId: 'anna', verticalKey: 'short_term_rental', status: 'completed', directOrderId: 'o1', createdAt: ago(200)}),
    put('investmentInquiries/i1', {userId: 'anna', status: 'new', createdAt: ago(3)}),
    put('deals/d1', {userId: 'anna', clientPhone: '+66950001122', stage: 'closed', createdAt: ago(3)}),
    put('enquiries/e1', {userId: 'guest_x', clientPhone: '+66950009999', enquiryType: 'booking_inquiry', status: 'new', createdAt: ago(1)}),
    put('deals/d2', {destinationId: 'bali', userId: 'boris', stage: 'closed', createdAt: ago(1)}),
    db.doc('analyticsEvents/a1').set({name: 'project_view', sessionId: 'session01', props: {kind: 'own_here', destination: 'phuket'}, at: ago(2)}),
    db.doc('analyticsEvents/a2').set({name: 'contact_click', sessionId: 'session01', props: {kind: 'buy', destination: 'phuket'}, at: ago(1)}),
  ])
  const report = await marketSnapshot(db, 'phuket', 30)
  assert.deepEqual(report.rentToBuy, {guests: 1, buyers: 1, fromStay: 1, closed: 1, closedFromStay: 1, seen: 1, opened: 1})
  assert.equal(report.groups.length, 10)
  assert.equal(report.groups.find(g => g.source === 'bookings')!.created, 0)
})
