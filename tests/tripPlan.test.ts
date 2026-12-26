import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BookingRecord, CustomerEnquiry, Invoice, ServiceTicket } from '../src/types';
import {
  accountTrip, arrangedSteps, cleanTrip, emptyTrip, enquirySteps, inTrip, isTripTask, mergeTrip, nextStep, ownTask, planProgress, planSteps, requestCategory,
  stepOfCategory, tripDates, tripDetails, tripRecords, tripStepIds, tripTaskId, type TripStepId,
} from '../src/domain/tripPlan';
import { phuketServices } from '../src/data/phuketServices';

const today = '2030-07-01';
const lookup = (id: string): TripStepId | undefined => ({ car1: 'car', yacht1: 'leisure', grill: 'table', ft: 'fast' } as Record<string, TripStepId>)[id];
const booking = (row: Partial<BookingRecord>) => ({ id: 'b', userId: 'guest', stayId: 'villa', stayTitle: 'Villa', destinationId: 'phuket', durationMonths: 5, durationUnit: 'days',
  status: 'pending', checkInDate: '2030-07-10', verticalKey: 'short_term_rental', ...row }) as BookingRecord;
const enquiry = (row: Partial<CustomerEnquiry>) => ({ id: 'e', userId: 'guest', destinationId: 'phuket', enquiryType: 'service_enquiry', subjectTitle: 'Q', message: 'm', status: 'new', ...row }) as CustomerEnquiry;
const ticket = (row: Partial<ServiceTicket>) => ({ id: 't', userId: 'guest', destinationId: 'phuket', providerId: 'p', providerName: 'Driver', category: 'transfer', status: 'pending', dateScheduled: '2030-07-10', ...row }) as ServiceTicket;
const read = (rows: Partial<Parameters<typeof tripRecords>[0]>) => tripRecords({ uid: 'guest', destination: 'phuket', today, lookup, ...rows });
const state = (id: TripStepId, rows: Parameters<typeof read>[0], trip = emptyTrip()) => planSteps(trip, read(rows)).find((x) => x.id === id)!.state;

test('shows only the guest’s own live records of this destination', () => {
  const rows = read({ bookings: [booking({}), booking({ id: 'x', userId: 'other' }), booking({ id: 'y', destinationId: 'bali' }), booking({ id: 'z', status: 'cancelled' }),
    booking({ id: 'no', calendarDecision: 'unavailable' }), booking({ id: 'past', checkInDate: '2030-06-01' })],
  enquiries: [enquiry({ status: 'closed' }), enquiry({ id: 'theirs', userId: 'other' }), enquiry({ id: 'stale', createdAtText: '2030-01-01' })] });
  assert.deepEqual(rows.map((x) => x.id), ['b']);
  assert.deepEqual(read({ uid: '', bookings: [booking({ userId: '' })] }), []);
});

test('a step follows the order from request to confirmation', () => {
  assert.equal(state('stay', {}), 'open');
  assert.equal(state('stay', { bookings: [booking({})] }), 'wait');
  assert.equal(state('stay', { bookings: [booking({})], invoices: [{ referenceId: 'b', status: 'unpaid' } as Invoice] }), 'pay');
  assert.equal(state('stay', { bookings: [booking({ status: 'escrow' })] }), 'confirmed');
  assert.equal(state('transfer', { tickets: [ticket({})] }), 'wait');
  assert.equal(state('transfer', { tickets: [ticket({ status: 'assigned' })] }), 'confirmed');
  assert.equal(state('fast', { enquiries: [enquiry({ serviceId: 'ft' })] }), 'sent');
  assert.equal(state('fast', { enquiries: [enquiry({ serviceId: 'ft', status: 'replied' })] }), 'answered');
  assert.equal(state('fast', { enquiries: [enquiry({ serviceId: 'ft', status: 'scheduled' })] }), 'confirmed');
  assert.equal(state('car', { bookings: [booking({ stayId: 'car1', verticalKey: 'experience_charter', status: 'active' })] }), 'confirmed');
  assert.equal(state('stay', { bookings: [booking({ stayId: 'car1', verticalKey: 'experience_charter', status: 'active' })] }), 'open', 'a car never counts as a home');
});

test('one concierge request covers every step it names and nothing else', () => {
  const row = enquiry({ situationCategory: requestCategory(['transfer', 'car', 'fast']) });
  assert.deepEqual(enquirySteps(row, lookup), ['transfer', 'car', 'fast']);
  assert.deepEqual(enquirySteps(enquiry({ situationCategory: 'trip:bogus+car+car' }), lookup), ['car']);
  assert.ok(requestCategory(arrangedSteps).length <= 60, 'fits the stored field');
  assert.deepEqual(enquirySteps(enquiry({ enquiryType: 'property_question' }), lookup), [], 'a question is not a booking request');
  assert.deepEqual(enquirySteps(enquiry({ serviceId: 'unknown' }), lookup), [], 'never guessed');
});

test('guest marks close or hide a step, but a real order is never hidden', () => {
  const marks = (m: 'done' | 'skip') => ({ ...emptyTrip(), marks: { stay: m } });
  assert.equal(state('stay', {}, marks('done')), 'done');
  assert.equal(state('stay', {}, marks('skip')), 'skip');
  assert.equal(state('stay', { bookings: [booking({})] }, marks('skip')), 'wait');
  const steps = planSteps({ ...emptyTrip(), marks: { flight: 'done', car: 'skip' } }, read({ bookings: [booking({ status: 'active' })] }));
  assert.deepEqual(planProgress(steps, [{ id: '1', title: 'x', done: true }]), { done: 3, total: tripStepIds.length });
});

test('the next step is our answer, then a payment, then the first thing not started', () => {
  const next = (rows: Parameters<typeof read>[0]) => nextStep(planSteps(emptyTrip(), read(rows)));
  assert.equal(next({}), 'stay');
  assert.equal(next({ bookings: [booking({ status: 'active' })] }), 'flight');
  assert.equal(next({ enquiries: [enquiry({ serviceId: 'grill', status: 'replied' })] }), 'table');
});

test('dates come from the guest, otherwise from the nearest stay, and keep other trips apart', () => {
  const rows = read({ bookings: [booking({ guestsCount: 4 }), booking({ id: 'later', checkInDate: '2030-12-01' })] });
  const dates = tripDates(emptyTrip(), rows);
  assert.deepEqual(dates, { from: '2030-07-10', to: '2030-07-15', guests: 4, stay: 'b' });
  assert.deepEqual(rows.filter((x) => inTrip(x, dates)).map((x) => x.id), ['b']);
  assert.equal(tripDates({ ...emptyTrip(), from: '2030-08-01', to: '2030-08-05' }, rows).from, '2030-08-01');
});

test('stored plans are read safely and a finished trip starts over', () => {
  assert.deepEqual(cleanTrip({ from: '2030-02-31', to: 'x', guests: 900, marks: { stay: 'hack', nope: 'done', car: 'skip' } }, today), { from: '', to: '', guests: 2, marks: { car: 'skip' } });
  assert.deepEqual(cleanTrip({ from: '2030-06-01', to: '2030-06-10', guests: 4, marks: { car: 'done' } }, today), { ...emptyTrip(), guests: 4 });
  const trip = { from: '2030-07-10', to: '2030-07-15', guests: 30, marks: Object.fromEntries(tripStepIds.map((id) => [id, 'asked'])) };
  assert.ok(tripDetails(trip as never).length < 1000, 'fits the stored field');
  const base = { userId: 'guest', destinationId: 'phuket', category: 'arrival' as const, status: 'pending' as const, dueDate: '', title: 'x' };
  const tasks = [{ ...base, id: tripTaskId('phuket'), details: tripDetails(trip as never) }, { ...base, ...ownTask('phuket', ' Права '), id: 'o' }, { ...base, id: 'life', details: 'life:visa' }];
  const saved = accountTrip(tasks, 'phuket', today);
  assert.equal(saved.trip?.guests, 30);
  assert.deepEqual(saved.own, [{ id: 'o', title: 'Права', done: false }]);
  assert.deepEqual(tasks.map(isTripTask), [true, true, false]);
  assert.equal(accountTrip(tasks, 'bali', today).trip, null);
});

test('a plan started before sign-in fills the gaps of the account and never overrides it', () => {
  const local = { ...emptyTrip(), from: '2030-07-10', to: '2030-07-15', guests: 3, marks: { car: 'skip' as const, flight: 'done' as const } };
  assert.equal(mergeTrip(null, local), local);
  assert.deepEqual(mergeTrip({ ...emptyTrip(), marks: { car: 'done' } }, local), { ...local, marks: { car: 'done', flight: 'done' } });
  assert.equal(mergeTrip({ ...emptyTrip(), from: '2030-09-01', to: '2030-09-05' }, local).from, '2030-09-01');
});

test('every arrival service of the catalogue finds its step', () => {
  const step = (leaf: string) => stepOfCategory(phuketServices.find((x) => x.leaf === leaf)?.category);
  assert.equal(step('airport'), 'transfer');
  assert.equal(step('scooter'), 'car');
  assert.equal(stepOfCategory('fast_track'), 'fast');
  assert.equal(stepOfCategory('Airport Fast-Track'), 'fast');
  assert.equal(stepOfCategory('Airport Transfer'), 'transfer');
  assert.equal(stepOfCategory('cleaning'), undefined);
});

test('editorial events become personal plan items only, deduplicated and bounded',async()=>{
  const {appendEventToTrip,emptyTrip}=await import('../src/domain/tripPlan');
  const initial={...emptyTrip(),own:[]};
  const added=appendEventToTrip(initial,'event-id','Workshop · 26 Dec');
  assert.ok(added);
  assert.deepEqual(added.own,[{id:'event-id',title:'Workshop · 26 Dec',done:false}]);
  assert.equal(appendEventToTrip(added,'event-id','Workshop · 26 Dec'),added);
  assert.equal(appendEventToTrip({...initial,own:Array.from({length:30},(_,i)=>({id:String(i),title:String(i),done:false}))},'new','New event'),null);
});
