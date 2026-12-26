import type { BookingRecord, CustomerEnquiry, Invoice, RelocationTask, ServiceTicket } from '../types';
import type { DirectOrder } from './direct';
import { isTableThread } from './guestThread';
import { isAirportRequest } from './tripContinuity';

// One plan for one trip. Nothing about an order is stored here: a step reads its state from the guest's own
// bookings, orders, requests and basket. The plan itself keeps only what the guest says: dates, party, marks, own items.
export const tripStepIds = ['stay', 'flight', 'docs', 'insurance', 'fast', 'transfer', 'car', 'leisure', 'table'] as const;
export type TripStepId = (typeof tripStepIds)[number];
export const isTripStep = (id: unknown): id is TripStepId => tripStepIds.includes(id as TripStepId);
/** Steps the team can arrange. The others the guest ticks off alone. */
export const arrangedSteps: TripStepId[] = ['stay', 'docs', 'fast', 'transfer', 'car', 'leisure', 'table'];

/** done: arranged by the guest. skip: not needed. asked: a request sent without an account, so its thread is not visible here. */
export type TripMark = 'done' | 'skip' | 'asked';
export type OwnItem = { id: string; title: string; done: boolean };
export type Trip = { from: string; to: string; guests: number; marks: Partial<Record<TripStepId, TripMark>> };
export type LocalTrip = Trip & { own: OwnItem[] };
export const emptyTrip = (): Trip => ({ from: '', to: '', guests: 2, marks: {} });

const day = (value: unknown): string => {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return '';
  const at = Date.parse(value);
  return Number.isFinite(at) && new Date(at).toISOString().slice(0, 10) === value ? value : '';
};
const shift = (value: string, days: number) => new Date(Date.parse(value) + days * 864e5).toISOString().slice(0, 10);

/** Reads a stored plan. A finished trip gives way to a new one: only the party size survives. */
export function cleanTrip(value: unknown, today: string): Trip {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const guests = Number.isInteger(v.guests) && Number(v.guests) >= 1 && Number(v.guests) <= 30 ? Number(v.guests) : 2;
  const from = day(v.from), to = day(v.to);
  if ((to || from) && (to || from) < today) return { ...emptyTrip(), guests };
  const marks: Trip['marks'] = {};
  for (const [id, mark] of Object.entries((v.marks && typeof v.marks === 'object' ? v.marks : {}) as object))
    if (isTripStep(id) && ['done', 'skip', 'asked'].includes(mark)) marks[id] = mark;
  return { from, to: from && to > from ? to : '', guests, marks };
}
export function cleanOwn(value: unknown): OwnItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x) => typeof x?.id === 'string' && typeof x?.title === 'string' && x.title.trim())
    .slice(0, 30).map((x) => ({ id: x.id, title: x.title.trim().slice(0, 200), done: x.done === true }));
}

// The signed-in guest's plan lives in the private checklist collection that already exists: one record for the
// trip and one per own item. The details field tells them from the steps of «Мой план».
const planPrefix = 'trip:', ownNote = 'trip-own';
export const tripTaskId = (destination: string) => 'trip_' + destination;
export const tripDetails = (trip: Trip) => planPrefix + JSON.stringify(trip);
export const isTripTask = (task: Pick<RelocationTask, 'details'>) => task.details === ownNote || task.details.startsWith(planPrefix);
export const ownTask = (destinationId: string, title: string) =>
  ({ destinationId, title: title.trim().slice(0, 200), category: 'arrival' as const, dueDate: '', details: ownNote });
export function accountTrip(tasks: readonly RelocationTask[], destination: string, today: string): { trip: Trip | null; own: OwnItem[] } {
  const rows = tasks.filter((x) => x.destinationId === destination);
  const saved = rows.find((x) => x.id === tripTaskId(destination) && x.details.startsWith(planPrefix));
  let trip: Trip | null = null;
  if (saved) try { trip = cleanTrip(JSON.parse(saved.details.slice(planPrefix.length)), today); } catch { trip = emptyTrip(); }
  return { trip, own: rows.filter((x) => x.details === ownNote).map((x) => ({ id: x.id, title: x.title, done: x.status === 'completed' })) };
}
/** A plan started before sign-in joins the account: the account keeps its answers, the device fills the gaps. */
export function mergeTrip(account: Trip | null, local: Trip): Trip {
  if (!account) return local;
  const dated = account.from ? account : local;
  return { from: dated.from, to: dated.to, guests: account.from ? account.guests : local.guests, marks: { ...local.marks, ...account.marks } };
}

/** Service categories, catalogue leaves and vertical ids, whichever a record carries. */
export function stepOfCategory(category: string | undefined): TripStepId | undefined {
  const key = (category ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (/^(airport_?)?(transfers?|driver|chauffeur)(_airport)?$|^трансферы?$|^executive_transfers$/.test(key)) return 'transfer';
  if (/fast_?track|^fast$|^border$|^immigration$|^vip_corridor$/.test(key)) return 'fast';
  if (/^(auto_rental|car|cars|suvs|rental|scooters?|motorbikes?|motorcycles?|mobility|vehicle|car_rental|car_&_motorbike_rental)$/.test(key)) return 'car';
  if (/^(visas?|dtv)(_|$)/.test(key)) return 'docs';
  if (/^(restaurants?|dining|table)$/.test(key)) return 'table';
  if (/^(yachts?|tours?|experiences?|sea_programs|shows_events|experience_charter)$/.test(key)) return 'leisure';
  return undefined;
}

const requestPrefix = 'trip:';
/** One request may cover several steps; staff and the plan read them from the same field. */
export const requestCategory = (steps: readonly TripStepId[]) => requestPrefix + steps.join('+');
export type StepLookup = (id: string) => TripStepId | undefined;
type EnquiryLike = Pick<CustomerEnquiry, 'enquiryType' | 'subjectTitle' | 'message'> &
  Partial<Pick<CustomerEnquiry, 'id' | 'status' | 'userId' | 'destinationId' | 'serviceId' | 'propertyId' | 'situationCategory' | 'relatedBookingId' | 'request'>>;
export function enquirySteps(row: EnquiryLike, lookup: StepLookup): TripStepId[] {
  if (row.situationCategory?.startsWith(requestPrefix))
    return [...new Set(row.situationCategory.slice(requestPrefix.length).split('+').filter(isTripStep))];
  if (row.request) return [row.request.kind === 'table' ? 'table' : 'leisure'];
  if (row.enquiryType === 'booking_inquiry' || row.enquiryType === 'rental_booking') return ['stay'];
  const full = { id: '', userId: '', destinationId: '', status: 'new' as const, ...row };
  if (isAirportRequest(full)) return ['transfer'];
  if (isTableThread(full)) return ['table'];
  const step = row.serviceId ? lookup(row.serviceId) : undefined;
  if (row.enquiryType === 'service_enquiry') return step ? [step] : [];
  if (row.enquiryType === 'experience_enquiry') return [step ?? 'leisure'];
  return [];
}

export type RecordState = 'sent' | 'answered' | 'cart' | 'wait' | 'pay' | 'confirmed';
export type TripRecord = { kind: 'booking' | 'ticket' | 'direct' | 'enquiry' | 'cart'; id: string; title: string; day: string; until: string; state: RecordState; steps: TripStepId[]; relatedBookingId?: string; guests?: number };
type Cart = { id: string; title: string; destinationId: string; payload: { kind: string } & Record<string, any> };
type Sources = {
  uid: string; destination: string; today: string; lookup: StepLookup;
  bookings?: readonly BookingRecord[]; tickets?: readonly ServiceTicket[]; enquiries?: readonly CustomerEnquiry[];
  invoices?: readonly Invoice[]; direct?: readonly DirectOrder[]; cart?: readonly Cart[];
};

function lastDay(row: BookingRecord) {
  const start = day(row.checkInDate);
  if (!start) return '';
  const count = Math.max(1, row.durationMonths || 1);
  if (row.durationUnit === 'days') return shift(start, count);
  const end = new Date(start + 'T00:00:00Z');
  end.setUTCMonth(end.getUTCMonth() + count);
  return end.toISOString().slice(0, 10);
}
const homes = ['short_term_rental', 'long_term_rental'];

/** The guest's own live records in this destination. Cancelled, refused and finished ones are history, not a plan. */
export function tripRecords(s: Sources): TripRecord[] {
  const mine = (row: { userId: string; destinationId: string }) => !!s.uid && row.userId === s.uid && row.destinationId === s.destination;
  const rows: TripRecord[] = [];
  const unpaid = new Set((s.invoices ?? []).filter((x) => x.status === 'unpaid' && !x.cancelledAt).map((x) => x.referenceId));
  for (const b of s.bookings ?? []) {
    if (!mine(b) || b.status === 'cancelled' || b.calendarDecision === 'unavailable' || b.departedAt) continue;
    const home = b.verticalKey ? homes.includes(b.verticalKey) : !/^(ch|off)_/.test(b.stayId);
    rows.push({ kind: 'booking', id: b.id, title: b.stayTitle, day: day(b.checkInDate), until: lastDay(b), relatedBookingId: b.relatedBookingId, guests: b.guestsCount,
      steps: [home ? 'stay' : s.lookup(b.stayId) ?? 'leisure'],
      state: b.status !== 'pending' ? 'confirmed' : unpaid.has(b.id) ? 'pay' : 'wait' });
  }
  for (const x of s.tickets ?? []) {
    if (!mine(x) || x.status === 'cancelled') continue;
    const step = s.lookup(x.providerId) ?? stepOfCategory(x.category), at = day(x.dateScheduled);
    rows.push({ kind: 'ticket', id: x.id, title: x.providerName, day: at, until: at, relatedBookingId: x.relatedBookingId, steps: step ? [step] : [],
      state: x.status !== 'pending' ? 'confirmed' : unpaid.has(x.id) ? 'pay' : 'wait' });
  }
  const linked = new Set((s.bookings ?? []).map((b) => b.directOrderId).filter(Boolean));
  for (const x of s.direct ?? []) {
    // A direct order names its kind only for rentals. The others are listed without closing a step by a guess.
    if (x.buyerId !== s.uid || !s.uid || ['cancelled', 'refunded'].includes(x.status) || linked.has(x.id)) continue;
    const step = x.rentalKind === 'home' ? 'stay' : x.rentalKind === 'vehicle' ? 'car' : x.rentalKind === 'yacht' ? 'leisure' : undefined;
    rows.push({ kind: 'direct', id: x.id, title: x.title, day: day(x.date), until: day(x.endDate) || day(x.date), steps: step ? [step] : [],
      state: x.status === 'requested' ? 'wait' : 'confirmed' });
  }
  for (const x of s.enquiries ?? []) {
    if (!mine(x) || x.status === 'closed' || !['service_enquiry', 'experience_enquiry', 'booking_inquiry', 'rental_booking'].includes(x.enquiryType)) continue;
    const at = day(x.checkInDate), asked = day(x.createdAtText);
    // An undated request that nobody closed stops being part of the plan after four months.
    if (!at && asked && asked < shift(s.today, -120)) continue;
    rows.push({ kind: 'enquiry', id: x.id, title: x.subjectTitle, day: at, until: day(x.checkOutDate) || at, relatedBookingId: x.relatedBookingId,
      steps: enquirySteps(x, s.lookup), state: x.status === 'replied' ? 'answered' : x.status === 'scheduled' ? 'confirmed' : 'sent' });
  }
  for (const x of s.cart ?? []) {
    if (x.destinationId !== s.destination) continue;
    const p = x.payload, at = day(p.bookingDate ?? p.checkInDate ?? p.serviceDate);
    const step = p.kind === 'stay' || p.kind === 'complex_unit' ? 'stay'
      : p.kind === 'service' ? stepOfCategory(p.provider?.category)
      : s.lookup(p.offering?.id ?? p.charter?.id ?? '') ?? (p.kind === 'charter' ? 'leisure' : undefined);
    rows.push({ kind: 'cart', id: x.id, title: x.title, day: at, until: at, state: 'cart', steps: step ? [step] : [] });
  }
  return rows.filter((x) => !x.until || x.until >= s.today).sort((a, b) => (a.day || '9').localeCompare(b.day || '9'));
}

/** The guest's own dates win. Otherwise the nearest booked stay sets the dates and the party. */
export function tripDates(trip: Trip, records: readonly TripRecord[]) {
  if (trip.from) return { from: trip.from, to: trip.to, guests: trip.guests, stay: '' };
  const stay = records.find((x) => x.kind === 'booking' && x.steps[0] === 'stay' && x.day);
  return { from: stay?.day ?? '', to: stay?.until ?? '', guests: stay?.guests || trip.guests, stay: stay?.id ?? '' };
}
/** A record of another trip must not tick a step of this one. Undated records belong to the current plan. */
export function inTrip(row: TripRecord, dates: { from: string; to: string }) {
  if (!row.day || !dates.from) return true;
  return row.day <= shift(dates.to || shift(dates.from, 30), 2) && (row.until || row.day) >= shift(dates.from, -2);
}

export type StepState = RecordState | TripMark | 'open';
const strength: RecordState[] = ['cart', 'sent', 'answered', 'wait', 'pay', 'confirmed'];
export type PlanStep = { id: TripStepId; state: StepState; records: TripRecord[] };
export function planSteps(trip: Trip, records: readonly TripRecord[]): PlanStep[] {
  return tripStepIds.map((id) => {
    const own = records.filter((x) => x.steps.includes(id));
    const best = own.reduce<RecordState | undefined>((top, x) => (!top || strength.indexOf(x.state) > strength.indexOf(top) ? x.state : top), undefined);
    const mark = trip.marks[id];
    // A real order speaks louder than «не нужно», but the guest may close a step whose thread is still open.
    const state: StepState = best === 'confirmed' ? 'confirmed' : mark === 'done' ? 'done' : best ?? mark ?? 'open';
    return { id, state, records: own };
  });
}
export const stepReady = (state: StepState) => state === 'confirmed' || state === 'done';
export function planProgress(steps: readonly PlanStep[], own: readonly OwnItem[]) {
  const needed = steps.filter((x) => x.state !== 'skip');
  return { done: needed.filter((x) => stepReady(x.state)).length + own.filter((x) => x.done).length, total: needed.length + own.length };
}
/** The one step to look at now: our answer first, then a payment, then the first thing not started. */
export function nextStep(steps: readonly PlanStep[]): TripStepId | undefined {
  for (const state of ['answered', 'pay', 'cart', 'open'] as const) {
    const found = steps.find((x) => x.state === state);
    if (found) return found.id;
  }
  return undefined;
}

// Before sign-in the plan stays on this device.
const key = (destination: string) => 'myuno.trip.v1.' + destination;
export function readLocalTrip(destination: string, today: string): LocalTrip | null {
  try {
    const raw = localStorage.getItem(key(destination));
    if (!raw) return null;
    const value = JSON.parse(raw);
    return { ...cleanTrip(value, today), own: cleanOwn(value?.own) };
  } catch { return null; }
}
// An editorial event is a personal checklist item, never a booking or a cart line.
export function appendEventToTrip(trip:LocalTrip,eventId:string,title:string):LocalTrip|null {
  const itemTitle=title.trim().slice(0,200);
  if(!itemTitle||!eventId||trip.own.length>=30&&!trip.own.some(x=>x.id===eventId||x.title===itemTitle))return null;
  if(trip.own.some(x=>x.id===eventId||x.title===itemTitle))return trip;
  return {...trip,own:[...trip.own,{id:eventId,title:itemTitle,done:false}]};
}
export function writeLocalTrip(destination: string, trip: LocalTrip | null) {
  try {
    if (trip) localStorage.setItem(key(destination), JSON.stringify(trip));
    else localStorage.removeItem(key(destination));
  } catch { /* private mode: the plan lives until reload */ }
}
/** A visitor without an account sent a request from anywhere on the site. */
export function noteAsked(destination: string, steps: readonly TripStepId[], today: string) {
  if (!steps.length) return;
  const trip = readLocalTrip(destination, today) ?? { ...emptyTrip(), own: [] };
  for (const id of steps) if (trip.marks[id] !== 'done') trip.marks[id] = 'asked';
  writeLocalTrip(destination, trip);
}
