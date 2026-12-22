import test from 'node:test'
import assert from 'node:assert/strict'
import {guestContact, guestPhone, isGuestUid} from '../src/domain/guestRequest'
import {defaultDesk, deskStats, nextReminder, readDesk, workingDue, workingMinutes, type Lead} from '../src/domain/leadDesk'
import {acceptedCommissionPcts, categoryCommissionPct, expectedCommissionPct, issuedAt, PARTNER_FIRST_SINCE} from '../src/domain/pricing'
import {resolveCommission} from '../src/utils/platformRegistries'

const at = (local: string) => Date.parse(local + ':00+07:00')
const desk = defaultDesk('desk@example.test')
const lead = (patch: Partial<Lead>): Lead => ({id: 'enq_1', key: 'k', kind: 'stay', destinationId: 'phuket', state: 'open', createdAt: at('2027-01-10T12:00'), level: 0, ...patch})

test('a guest phone is kept only when it can be called back from any country', () => {
  assert.equal(guestPhone('+7 (916) 123-45-67'), '+79161234567')
  assert.equal(guestPhone('8 916 123 45 67'), '+79161234567')
  assert.equal(guestPhone('081 234 5678'), '+66812345678')
  assert.equal(guestPhone('0066812345678'), '+66812345678')
  for (const bad of ['916 123 45 67', '+123', '', 'call me', '+7916123456789012', null]) assert.equal(guestPhone(bad), '')
})

test('scripts and incomplete contacts are refused', () => {
  const ok = {name: '  Анна   К. ', phone: '+79161234567', channel: 'telegram', website: ''}
  assert.deepEqual(guestContact(ok), {name: 'Анна К.', phone: '+79161234567', channel: 'telegram'})
  assert.equal(guestContact({...ok, website: 'http://spam.test'}), null)
  assert.equal(guestContact({...ok, channel: 'fax'}), null)
  assert.equal(guestContact({...ok, name: 'A'}), null)
  assert(isGuestUid('guest_' + 'a'.repeat(32)))
  assert(!isGuestUid('x7Yb2kQ9aZcT4mNpR8sVwE1fGhJ3'))
})

test('the response clock stops overnight', () => {
  assert.equal(workingDue(at('2027-01-10T12:00'), 15, desk), at('2027-01-10T12:15'))
  assert.equal(workingDue(at('2027-01-10T20:50'), 15, desk), at('2027-01-11T09:05'))
  assert.equal(workingDue(at('2027-01-10T23:30'), 15, desk), at('2027-01-11T09:15'))
  assert.equal(workingDue(at('2027-01-10T03:00'), 15, desk), at('2027-01-10T09:15'))
  assert.equal(workingMinutes(at('2027-01-10T20:50'), at('2027-01-11T09:05'), desk), 15)
  assert.equal(workingMinutes(at('2027-01-10T23:00'), at('2027-01-11T08:00'), desk), 0)
})

test('two reminders until someone takes a request, one more until they answer', () => {
  const open = lead({})
  assert.deepEqual(nextReminder(open, desk, at('2027-01-10T12:01')), {due: false, nextAt: at('2027-01-10T12:15')})
  assert.deepEqual(nextReminder(open, desk, at('2027-01-10T12:15')), {due: true, nextAt: at('2027-01-10T12:30')})
  assert.deepEqual(nextReminder({...open, level: 1}, desk, at('2027-01-10T12:30')), {due: true, nextAt: null})
  assert.deepEqual(nextReminder({...open, level: 2}, desk, at('2027-01-10T18:00')), {due: false, nextAt: null})
  const taken = lead({state: 'taken', takenAt: at('2027-01-10T12:10')})
  assert.deepEqual(nextReminder(taken, desk, at('2027-01-10T12:40')), {due: true, nextAt: null})
  assert.deepEqual(nextReminder(lead({state: 'answered'}), desk, at('2027-01-10T18:00')), {due: false, nextAt: null})
})

test('the desk reports the median and never counts waiting requests as fast', () => {
  const created = at('2027-01-10T12:00')
  const answered = [5, 10, 60].map(m => lead({state: 'answered', answeredAt: created + m * 60000}))
  assert.deepEqual(deskStats([...answered, lead({})], desk), {total: 4, answered: 3, waiting: 1, medianMinutes: 10, onTimePct: 67})
  assert.deepEqual(deskStats([], desk), {total: 0, answered: 0, waiting: 0, medianMinutes: null, onTimePct: null})
})

test('settings that would stop the clock are refused', () => {
  assert.deepEqual(readDesk(desk), desk)
  for (const bad of [{takeMinutes: 0}, {open: '21:00', close: '09:00'}, {emails: []}, {emails: ['not mail']}, {operators: [{telegramId: 'x', name: 'A', uid: ''}]},
    {operators: [{telegramId: '123', name: 'A', uid: ''}, {telegramId: '123', name: 'B', uid: ''}]}]) assert.throws(() => readDesk({...desk, ...bad}))
})

test('one commission order everywhere: offer, partner, catalogue section, default', () => {
  const partner = {status: 'approved', commissionOverridePct: 10} as any
  const cases: [number | undefined, number | undefined, number | undefined, number][] = [
    [8, 10, 12, 8], [undefined, 10, 12, 10], [undefined, undefined, 15, 15], [undefined, undefined, undefined, 12], [0, 10, 15, 0], [undefined, 0, 15, 0],
  ]
  for (const [offer, agreed, section, expected] of cases) {
    const server = expectedCommissionPct({registryDefaultPct: 12, listingOverridePct: offer, partnerOverridePct: agreed, categoryPct: section})
    const client = resolveCommission({grossAmount: 1000, verticalKey: 'local_service', listingOverridePct: offer, categoryPct: section,
      partnerAccount: agreed === undefined ? null : {...partner, commissionOverridePct: agreed},
      commissionsRegistry: {verticalDefaults: {local_service: 12}} as any})
    assert.equal(server, expected)
    assert.equal(client.ratePct, expected)
    assert.equal(client.platformCommissionAmount + client.providerPayoutAmount, 1000)
  }
  assert.equal(categoryCommissionPct(0.125), 12.5)
  assert.equal(categoryCommissionPct(undefined), undefined)
})

test('invoices issued under the old rate order still settle, new ones follow the agreement only', () => {
  const rates = {registryDefaultPct: 12, categoryPct: 15, partnerOverridePct: 10}
  assert.deepEqual(acceptedCommissionPcts(rates, PARTNER_FIRST_SINCE), [10])
  assert.deepEqual(acceptedCommissionPcts(rates, undefined), [10], 'no server timestamp, no exception')
  assert.deepEqual(acceptedCommissionPcts(rates, PARTNER_FIRST_SINCE - 1), [10, 15])
  assert.deepEqual(acceptedCommissionPcts({...rates, categoryPct: 5}, 0), [10, 5])
  assert.deepEqual(acceptedCommissionPcts({...rates, listingOverridePct: 8}, 0), [8, 8])
  assert.deepEqual(acceptedCommissionPcts({registryDefaultPct: 12, partnerOverridePct: 10}, 0), [10, 10])
  assert.equal(issuedAt({createdAt: {toMillis: () => 7}}), 7)
  for (const bad of [{createdAt: '2020-01-01'}, {createdAt: 1}, {}, null]) assert.equal(issuedAt(bad), undefined)
})
