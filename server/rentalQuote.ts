import {charterTrack} from '../src/domain/partnerScope';
import { destinationDay } from '../src/domain/destinationClock';
import { regionalNightlyCheck } from './regionalStay';
import {matchesAgreement} from './partnerCommitment';
import {allocateRoom,type Occupancy} from '../src/domain/roomCapacity';
import {bookingNotice} from '../src/domain/residenceTerms';
import { dayGroup } from './physicalCalendar';
import { isDemoDocument } from '../src/data/seedPaths';
import { FieldPath, type DocumentData, type Firestore, type Transaction } from 'firebase-admin/firestore';
import type { DirectInput } from '../src/domain/direct';
import { charterGrossUsd } from '../src/domain/checkoutPrice';
import { unitScope } from '../src/domain/tariffs';
import { minAllowedStayDays, stayRange } from '../src/domain/realEstate';
import { rentalVertical } from '../src/domain/pricing';
import { DEFAULT_COMMISSIONS_REGISTRY, resolveCommission } from '../src/utils/platformRegistries';
import { categoryCommissionPct } from '../src/domain/pricing';
import { addDaysToIso, calculateAirbnbStayQuote, findOverrideForDate } from '../src/utils/pricingCalendar';
import type { PartnerAccount } from '../src/types';

function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
const validId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(v);
const validRate = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 50;
const price = (value: unknown): number => {
  check(typeof value === 'number' && Number.isFinite(value) && value > 0, 'Rate unavailable');
  return value;
};

// Keep document IDs identical to src/services/inventory.ts. Clients and direct
// orders must compete for the same create-only documents, never separate calendars.
function inventoryBase(listingId: string, unit?: string) {
  const clean = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
  return unit ? clean(listingId) + '_' + clean(unit).slice(0, 30) : clean(listingId);
}

async function availableLocks(
  db: Firestore,
  tx: Transaction,
  body: DirectInput,
  base: string,
  capacity: number,
  dates: string[],
  buffer: number,
) {
  const from = addDaysToIso(dates[0], -buffer);
  const through = addDaysToIso(dates[dates.length - 1], buffer);
  // Older reservations may predate locks. Count each active booking only once
  // even when it is represented both in bookings and in inventoryLocks.
  const bookings = await tx.get(
    db
      .collection('bookings')
      .where('stayId', '==', body.listingId)
      .where('status', 'in', ['pending', 'escrow', 'active']),
  );
  const active = bookings.docs.flatMap((row) => {
    const data = row.data();
    if (data.unitId && body.unitId && data.unitId !== body.unitId) return [];
    const range = stayRange(
      data.checkInDate,
      data.durationMonths,
      data.durationUnit === 'days' ? 'days' : 'months',
    );
    check(range, 'Invalid existing booking');
    return [{ id: row.id, from: addDaysToIso(range.start, -buffer), until: addDaysToIso(range.end, buffer) }];
  });
  const legacy: Occupancy = new Map();
  for (const date of dates) {
    const ids = new Set(active.filter((row) => row.from <= date && row.until > date).map((row) => row.id));
    if (ids.size) legacy.set(date, ids);
  }
  const resource = await allocateRoom(base, capacity, async key => {
    const prefix = key + '__';
    const snapshot = await tx.get(
      db.collection('inventoryLocks').orderBy(FieldPath.documentId())
        .startAt(prefix + from).endAt(prefix + through).select('bookingId'),
    );
    const occupied: Occupancy = new Map();
    for (const row of snapshot.docs) {
      const slot = row.id.slice(prefix.length);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(slot)) continue;
      for (let offset = -buffer; offset <= buffer; offset++) {
        const date = offset ? addDaysToIso(slot, offset) : slot;
        if (date < dates[0] || date > dates[dates.length - 1]) continue;
        const ids = occupied.get(date) ?? new Set<string>();
        ids.add(row.get('bookingId') || row.id);
        occupied.set(date, ids);
      }
    }
    return occupied;
  }, legacy);
  check(resource, 'Dates unavailable');
  return dates.map(date => resource + '__' + date);
}

/** Read-only phase. The caller must tx.create every lock before committing the order. */
export async function rentalQuote(db: Firestore, tx: Transaction, body: DirectInput, uid: string) {
  const { listingId, source, quantity, date, unitId, amountUsd } = body;
  const durationUnit = body.durationUnit ?? 'days';
  const monthly = durationUnit === 'months';
  const guests = body.guestsCount ?? 1;
  const accommodation = source === 'properties' || source === 'stays';
  check(accommodation || source === 'charters' || source === 'mobility', 'Invalid rental source');
  check(
    validId(listingId) &&
      validId(uid) &&
      (unitId === undefined || (source === 'properties' && validId(unitId))),
    'Invalid rental reference',
  );
  check(durationUnit === 'days' || monthly, 'Invalid rental unit');
  check(
    Number.isSafeInteger(quantity) && quantity > 0 && quantity <= (monthly ? 12 : accommodation ? 180 : 60),
    'Invalid rental duration',
  );
  check(
    Number.isSafeInteger(guests) && guests > 0 && (Number.isSafeInteger(amountUsd) || (source==='properties' && Number.isSafeInteger(Math.round(amountUsd*100)) && Math.round(amountUsd*100)/100===amountUsd)) && amountUsd > 0,
    'Invalid rental amount or guests',
  );
  check(
    typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      date >= new Date().toISOString().slice(0, 10),
    'Invalid start date',
  );
  const ref = db.collection(source === 'mobility' ? 'catalogOfferings' : source).doc(listingId);
  const [item, registry] = await tx.getAll(ref, db.doc('platformRegistries/commissions'));
  const listing = item.data();
  check(
    listing &&
      (listing.id === undefined || listing.id === listingId) &&
      !isDemoDocument(item.ref.parent.id, listingId) && listing.approvalStatus === 'approved' &&
      !listing.managedByTeam &&
      !listing.managedByInHouseTeam &&
      validId(listing.ownerId) &&
      listing.ownerId !== uid,
    'Rental unavailable',
  );
  if (accommodation) check(date >= destinationDay(listing.destinationId), 'Invalid local arrival date');
  const supplierId = listing.ownerId;
  check(
    typeof listing.title === 'string' && listing.title.trim() && listing.title.length <= 160,
    'Invalid listing title',
  );
  const title = listing.title.trim();
  let count = quantity;
  const override = listing.commissionOverridePct;
  let categoryPct: number | undefined;
  let capacity = 1;
  let unit: DocumentData | undefined;
  let key = inventoryBase(listingId);
  let quotedThb:number|undefined;
  let expected: number;
  if (source === 'charters') {
    check(!monthly && (listing.capacity == null || guests <= listing.capacity), 'Charter unavailable');
    expected = charterGrossUsd(
      { pricePerDay: listing.pricePerDay, pricePerWeek: listing.pricePerWeek },
      quantity,
    );
  } else if (source === 'mobility') {
    check(validId(listing.verticalId), 'Missing mobility category');
    const category = (await tx.get(db.collection('catalogVerticals').doc(listing.verticalId))).data();
    check(category?.isActive === true && category.group === 'mobility', 'Mobility category unavailable');
    if (category.commissionRate != null) {
      check(
        typeof category.commissionRate === 'number' && validRate(category.commissionRate * 100),
        'Invalid mobility commission',
      );
      categoryPct = categoryCommissionPct(category.commissionRate);
    }
    const pricing = listing.pricingUnit;
    check(monthly === (pricing === 'monthly'), 'Mobility duration mismatch');
    if (!monthly && pricing !== 'per_day') {
      count = 1;
      if (pricing === 'per_person')
        check(Number.isSafeInteger(listing.capacity) && quantity <= listing.capacity, 'Capacity exceeded');
      else if (pricing === 'per_hour') check(quantity <= 24, 'Invalid hours');
      else check(['per_trip', 'per_visit'].includes(pricing) && quantity === 1, 'Invalid trip quantity');
    }
    expected = Math.round(price(listing.priceAmount) * quantity);
  } else {
    if (source === 'properties') {
      check(
        Array.isArray(listing.dealModes) && listing.dealModes.includes(monthly ? 'rent_long' : 'rent_short'),
        'Rental mode unavailable',
      );
      if (unitId) {
        unit = (await tx.get(ref.collection('unitTypes').doc(unitId))).data();
        check(
          unit &&
            (!unit.id || unit.id === unitId) &&
            (!unit.propertyId || unit.propertyId === listingId) &&
            (!unit.ownerId || unit.ownerId === supplierId) &&
            (!unit.availabilityStatus || unit.availabilityStatus === 'available'),
          'Unit unavailable',
        );
        capacity = unit.availableCount;
        check(Number.isSafeInteger(capacity) && capacity > 0, 'Unit sold out');
        const summary = listing.unitSummaries?.find((entry: DocumentData) => entry.unitId === unitId);
        check(!summary || summary.availableCount === capacity, 'Unit inventory changed');
        check(!unit.availableFrom || unit.availableFrom === 'Available Now' || (stayRange(unit.availableFrom, 1, 'days') && unit.availableFrom <= date), 'Unit not yet available');
        if (monthly) check(!unit.minLeaseMonths || unit.minLeaseMonths <= quantity, 'Lease too short');
      } else {
        check(
          !listing.unitSummaries?.length && (await tx.get(ref.collection('unitTypes').limit(1))).empty,
          'Choose a unit',
        );
      }
      key = inventoryBase(listingId, unitId ?? listing.title);
    }
    const maxGuests = unit?.maxGuests ?? listing.maxGuests;
    check(maxGuests == null || guests <= maxGuests, 'Too many guests');
    const rate = price(
      unit
        ? monthly
          ? unit.pricePerMonth
          : unit.pricePerNight
        : source === 'properties'
          ? monthly
            ? listing.minPricePerMonth
            : listing.minPricePerNight
          : monthly
            ? listing.pricePerMonth
            : listing.pricePerNight,
    );
    expected = Math.round(rate * quantity);
    if (source === 'properties' && !monthly) {
      const quote = calculateAirbnbStayQuote({
        checkInDate: date,
        nights: quantity,
        guestsCount: guests,
        baseNightlyRate: rate,
        rateCard: listing.rateCard,
        destinationId:listing.destinationId,
        unitId,
      });
      check(
        !quote.belowMinNights &&
          !quote.aboveMaxNights &&
          !quote.violatesAdvanceNotice &&
          !quote.unavailableDates.length,
        'Stay unavailable',
      );
      quotedThb=quote.totalThb;
      expected = quote.totalUsd;
    }
  }
  check(expected === amountUsd, 'Rental price changed');
  const range = stayRange(date, count, durationUnit);
  check(range && range.days <= 480 && range.end > date, 'Invalid inventory interval');
  if (accommodation && !monthly) {
    const problem = await regionalNightlyCheck(db, tx, listing.destinationId, range.days);
    if (problem) throw new Error(problem);
  }
  const dates = Array.from({ length: range.days }, (_, i) => addDaysToIso(date, i));
  if (source === 'properties') {
    check(!bookingNotice(listing.rateCard,date,unitId,listing.destinationId).closed,'Booking deadline passed');
    check(
      range.days >= minAllowedStayDays(listing.legal) && range.days >= (unit?.minRentStayDays ?? 1),
      'Stay too short',
    );
    check(
      !dates.some((day) => findOverrideForDate(listing.rateCard?.dateOverrides, day, unitScope(listing.rateCard, unitId))?.blocked),
      'Blocked calendar dates',
    );
  }
  const verticalKey = accommodation ? rentalVertical(durationUnit, quantity) : 'experience_charter';
  const defaults = DEFAULT_COMMISSIONS_REGISTRY.verticalDefaults;
  const rate = registry.data()?.verticalDefaults?.[verticalKey] ?? defaults[verticalKey];
  let partnerAccount: PartnerAccount | undefined;
  if (listing.partnerId != null) {
    check(validId(listing.partnerId), 'Invalid partner');
    const partner = (await tx.get(db.collection('partnerAccounts').doc(listing.partnerId))).data();
    check(matchesAgreement(listing,partner,accommodation?'property_owner':source==='mobility'?'service_provider':charterTrack(listing.category)), 'Partner unavailable');
    partnerAccount = partner as PartnerAccount;
  }
  check(
    validRate(rate) &&
      (override == null || validRate(override)) &&
      (partnerAccount?.commissionOverridePct == null || validRate(partnerAccount.commissionOverridePct)),
    'Invalid rental commission',
  );
  const commission = resolveCommission({
    grossAmount: amountUsd,
    verticalKey,
    listingOverridePct: override,
    categoryPct,
    partnerAccount,
    commissionsRegistry: {
      ...DEFAULT_COMMISSIONS_REGISTRY,
      verticalDefaults: { ...defaults, [verticalKey]: rate },
    },
  });
  const buffer = Math.max(0, Math.min(3, Math.floor(listing.rateCard?.prepBufferDays ?? 0)));
  check(Number.isFinite(buffer), 'Invalid calendar buffer');
  // Read all original aliases in the same transaction. Existing reservations, old
  // locks and supplier closures stay authoritative even after a new agent joins.
  const group = await dayGroup(db,tx,body,supplierId,listing.destinationId);
  let sharedBuffer=buffer;
  if (group) {
    check(capacity===1,'Shared calendars require one physical asset');
    for(const peer of group.members) {
      const ref=db.collection(peer.source==='mobility'?'catalogOfferings':peer.source).doc(peer.listingId);
      const data=(await tx.get(ref)).data();
      check(data && data.destinationId===listing.destinationId && data.ownerId===peer.ownerId,'Calendar member changed');
      if(peer.unitId) check((await tx.get(ref.collection('unitTypes').doc(peer.unitId))).get('availableCount')===1,'Shared capacity changed');
      sharedBuffer=Math.max(sharedBuffer,Math.min(3,Math.floor(data.rateCard?.prepBufferDays??0)));
      check(Number.isFinite(sharedBuffer) && !dates.some(day=>findOverrideForDate(data.rateCard?.dateOverrides,day,unitScope(data.rateCard,peer.unitId))?.blocked),'Shared calendar closed');
    }
    for(const peer of group.members) {
      if(peer.listingId===listingId && peer.unitId===unitId) continue;
      await availableLocks(db,tx,{...body,listingId:peer.listingId,unitId:peer.unitId},inventoryBase(peer.listingId,peer.unitId),1,dates,sharedBuffer);
    }
  }
  const lockIds = await availableLocks(db, tx, body, key, capacity, dates, sharedBuffer);
  return {
    listing,
    supplierId,
    title,
    commissionRatePct: commission.ratePct,
    commissionSource: commission.source,
    verticalKey,
    calendar: group?.ref,
    lockIds,
    endDate: range.end,
    ...(quotedThb?{quotedThb}:{}),
    durationDays: range.days,
  };
}
