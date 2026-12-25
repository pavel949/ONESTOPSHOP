import {getThbPerUsd,isValidThbPerUsd,applies,satang,validThb} from '../domain/seasonRules';
import {destinationDay} from '../domain/destinationClock';
import {bookingNotice} from '../domain/residenceTerms';
import {arrivalTerms} from '../domain/residenceTerms';
import {stayRange} from '../domain/realEstate';
import {nightThb,tariffFor,unitScope} from '../domain/tariffs';
import { BookingRecord, CalendarDateOverride, PropertyRateCard } from '../types';

type SeasonKey = 'peak' | 'high' | 'green' | 'shoulder';

export interface CanonicalDayInfo {
  iso: string;
  status: 'available' | 'booked' | 'blocked';
  priceThb?: number;
  priceUsd: number;
  source: 'override' | 'weekend' | 'season' | 'base';
  season: SeasonKey;
  label?: string;
  bookingId?: string;
  guestName?: string;
}

export interface AirbnbStayQuote {
  nights: number;
  nightlyBreakdown: Array<{
    iso: string;
    priceThb?: number;
  priceUsd: number;
    source: CanonicalDayInfo['source'];
    season: SeasonKey;
  }>;
  subtotalUsd: number;
  avgNightlyUsd: number;
  losDiscountType: 'quarterly' | 'monthly' | 'weekly' | null;
  losDiscountPct: number;
  losDiscountUsd: number;
  promoDiscountType: 'early_bird' | 'last_minute' | null;
  promoDiscountPct: number;
  promoDiscountUsd: number;
  extraGuestsCount: number;
  extraGuestFeeTotal: number;
  cleaningFee: number;
  securityDeposit: number;
  totalThb?: number;
  totalUsd: number;
  unavailableDates: string[];
  bookedDates: string[];
  blockedDates: string[];
  minNightsRequired: number;
  maxNightsAllowed: number;
  belowMinNights: boolean;
  aboveMaxNights: boolean;
  violatesAdvanceNotice: boolean;
  advanceNoticeDays: number;
  seasonSummary: SeasonKey;
}

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseIsoDate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function addDaysToIso(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  const ms = e.getTime() - s.getTime();
  return Math.round(ms / 86400000);
}

function enumerateNights(checkInIso: string, nights: number): string[] {
  const safeNights = Math.max(1, Math.min(365, Math.round(nights)));
  const out: string[] = [];
  for (let i = 0; i < safeNights; i++) {
    out.push(addDaysToIso(checkInIso, i));
  }
  return out;
}

function getSeasonForIso(iso: string): SeasonKey {
  const d = parseIsoDate(iso);
  const month = d.getMonth() + 1;
  if (month === 12 || month === 1 || month === 2) return 'peak';
  if (month === 3 || month === 4 || month === 11) return 'high';
  return 'green';
}

function isWeekendIso(iso: string): boolean {
  const day = parseIsoDate(iso).getDay();
  // Friday (5) and Saturday (6) nights are standard Airbnb weekend nights
  return day === 5 || day === 6;
}

/**
 * Resolves occupied dates from canonical platform bookings for a property (and optionally unit).
 * Bookings with status 'cancelled' are ignored. Respects optional prepBufferDays.
 */
export function buildBookedDatesMap(params: {
  bookings?: BookingRecord[];
  propertyId?: string;
  unitName?: string;
  unitId?:string;
  prepBufferDays?: number;
  unitInventoryCount?: number;
}): Map<string, BookingRecord[]> {
  const {
    bookings = [],
    propertyId,
    unitName,
    prepBufferDays = 0,
  } = params;

  const map = new Map<string, BookingRecord[]>();
  if (!propertyId || bookings.length === 0) return map;

  const normUnit = unitName?.trim().toLowerCase();

  for (const b of bookings) {
    if (b.status === 'cancelled') continue;
    if (b.stayId !== propertyId) continue;

    // If caller filters by a specific unit name, match bookings for that unit (or property-wide bookings without a unit suffix)
    if (params.unitId && b.unitId) {
      if (params.unitId !== b.unitId) continue;
    } else if (normUnit) {
      const titleLower = (b.stayTitle || '').toLowerCase();
      const hasUnitSeparator = titleLower.includes('—') || titleLower.includes(' - ');
      if (hasUnitSeparator && !titleLower.includes(normUnit)) {
        continue;
      }
    }

    const startIso = b.checkInDate;
    if (!/^\d{4}-\d{2}-\d{2}/.test(startIso || '')) continue;

    const range=stayRange(startIso,b.durationMonths,b.durationUnit??'months');
    if(!range)continue;
    const stayNights=Math.min(480,range.days);
    const buffer = Math.max(0, Math.min(3, Math.floor(prepBufferDays)));
    for (let i = -buffer; i < stayNights + buffer; i++) {
      const dIso = addDaysToIso(startIso, i);
      const list = map.get(dIso) || [];
      list.push(b);
      map.set(dIso, list);
    }
  }

  return map;
}

/**
 * Resolves the highest-priority override for a given ISO date and unitId.
 * Unit-specific overrides take precedence over property-wide overrides.
 */
// Reset only the selected nights. Keep both tails and imported reservations.
export function clearCalendarRange(entries: CalendarDateOverride[], start:string,end:string,unitId?:string) {
  return entries.flatMap(ov=>{
    if(ov.annual&&!ov.blocked&&ov.unitId===unitId&&ov.startDate<=end){
      return [{...ov,exclusions:[...(ov.exclusions??[]),{start,end}]}];
    }
    if(ov.id.startsWith('ical_') || ov.unitId!==unitId || ov.endDate<start || ov.startDate>end)return [ov];
    const tails:CalendarDateOverride[]=[];
    if(ov.startDate<start)tails.push({...ov,endDate:addDaysToIso(start,-1)});
    if(ov.endDate>end)tails.push({...ov,id:ov.id+'_'+end,startDate:addDaysToIso(end,1)});
    return tails;
  });
}

export function findOverrideForDate(
  overrides: CalendarDateOverride[] | undefined,
  iso: string,
  scope?: string | readonly string[]
): CalendarDateOverride | null {
  if (!overrides || overrides.length === 0) return null;
  // Most specific first: the unit, then the category it belongs to.
  const scopes = !scope ? [] : typeof scope === 'string' ? [scope] : scope;
  const unitId = scopes[0];

  // An imported booking continues to hold inventory when a host changes the nightly rate.
  const imported = unitId && overrides.find(ov => ov.blocked && ov.unitId === unitId &&
    ov.id?.startsWith('ical_') && ov.startDate <= iso && iso <= ov.endDate);
  if (imported) return imported;
  // A category's imported reservations hold its own rooms, not a unit that is listed separately.
  const closure=overrides.find(ov=>ov.blocked&&(!ov.unitId||ov.unitId===unitId||(scopes.includes(ov.unitId)&&!ov.id?.startsWith('ical_')))&&ov.startDate<=iso&&iso<=ov.endDate);
  if(closure)return closure;
  let inherited: CalendarDateOverride | null = null;
  for (let i = overrides.length - 1; i >= 0; i--) {
    const ov = overrides[i];
    if (!ov.startDate || !ov.endDate) continue;
    if (!applies(ov,iso)) continue;
    if (ov.unitId !== unitId && ov.id?.startsWith('ical_')) continue;
    if (unitId && ov.unitId === unitId) {
      return ov;
    }
    if (ov.unitId ? scopes.includes(ov.unitId) && !inherited?.unitId : !inherited) {
      inherited = ov;
    }
  }
  return inherited;
}

export function getCanonicalDayInfo(
  iso: string,
  params: {
    baseNightlyRate: number;
    rateCard?: PropertyRateCard;
    unitId?: string;
    bookedMap?: Map<string, BookingRecord[]>;
    unitInventoryCount?: number;
    /** Nights fully taken across all guests, from the inventory lock ledger. */
    lockedNights?: Set<string>;
    thbPerUsd?: number;
  }
): CanonicalDayInfo {
  const {
    baseNightlyRate,
    rateCard,
    unitId,
    bookedMap,
    unitInventoryCount = 1,
    lockedNights,
    thbPerUsd,
  } = params;
  const fxRate = isValidThbPerUsd(thbPerUsd) ? thbPerUsd : getThbPerUsd();

  const season = getSeasonForIso(iso);
  const safeBase = Math.max(
    1,
    Math.round(
      baseNightlyRate ||
        rateCard?.baseNightlyRate ||
        rateCard?.highNightlyRate ||
        150
    )
  );

  // 1. Seasonal baseline rate
  let priceUsd = safeBase;
  let source: CanonicalDayInfo['source'] = 'base';

  if (rateCard) {
    if (season === 'peak' && rateCard.peakNightlyRate && rateCard.peakNightlyRate > 0) {
      priceUsd = Math.round(rateCard.peakNightlyRate);
      source = 'season';
    } else if (season === 'high' && rateCard.highNightlyRate && rateCard.highNightlyRate > 0) {
      priceUsd = Math.round(rateCard.highNightlyRate);
      source = 'season';
    } else if (season === 'green' && rateCard.greenNightlyRate && rateCard.greenNightlyRate > 0) {
      priceUsd = Math.round(rateCard.greenNightlyRate);
      source = 'season';
    }

    // Scale relative to unit's own base rate if unit differs significantly from complex high rate
    if (
      source === 'season' &&
      baseNightlyRate > 0 &&
      rateCard.highNightlyRate &&
      rateCard.highNightlyRate > 0 &&
      Math.abs(baseNightlyRate - rateCard.highNightlyRate) > 5
    ) {
      const ratio = baseNightlyRate / rateCard.highNightlyRate;
      priceUsd = Math.max(10, Math.round(priceUsd * ratio));
    }

    // 2. Weekend pricing (Fri & Sat nights)
    if (
      isWeekendIso(iso) &&
      rateCard.weekendNightlyRate &&
      rateCard.weekendNightlyRate > 0
    ) {
      // The weekend price is an uplift on the ordinary night. It must also hold in season,
      // otherwise a peak Friday would cost less than a peak Tuesday.
      const ordinary = rateCard.baseNightlyRate || rateCard.highNightlyRate || safeBase;
      priceUsd = source === 'season'
        ? Math.max(10, Math.round(priceUsd * rateCard.weekendNightlyRate / ordinary))
        : Math.max(10, Math.round(rateCard.weekendNightlyRate * safeBase / ordinary));
      source = 'weekend';
    }
  }

  const native=nightThb(rateCard,unitId,season==='peak'?'peak':season==='high'?'high':'low',isWeekendIso(iso));
  let priceThb:number|undefined;
  if(native){
    priceThb=native.price;
    priceUsd=priceThb/fxRate;
    source=native.source;
  }
  // 3. Canonical Calendar custom date override (price or manual host block)
  const override = findOverrideForDate(rateCard?.dateOverrides, iso, unitScope(rateCard, unitId));
  let status: CanonicalDayInfo['status'] = 'available';
  let label = override?.label;

  if (override) {
    if(validThb(override.nightlyThb)){
      priceThb=override.nightlyThb;
      priceUsd=override.nightlyThb/fxRate;
      source='override';
    } else if (typeof override.nightlyRate === 'number' && override.nightlyRate > 0) {
      priceThb=undefined;
      priceUsd = Math.round(override.nightlyRate);
      source = 'override';
    }
    else if (typeof override.adjustmentPct==='number' && override.adjustmentPct>=-95 && override.adjustmentPct<=500) {
      if(priceThb!==undefined){
        priceThb=Math.max(1,Math.round(satang(priceThb)*(100+override.adjustmentPct)/100))/100;
        priceUsd=priceThb/fxRate;
      }else priceUsd=Math.max(1,Math.round(priceUsd*(100+override.adjustmentPct)/100));
      source='override';
    }
    if (override.blocked) {
      status = 'blocked';
    }
  }

  // 4. Platform bookings check (inventory-aware for resorts/multi-unit types)
  const dayBookings = bookedMap?.get(iso) || [];
  let bookingId: string | undefined;
  let guestName: string | undefined;
  if (dayBookings.length > 0) {
    bookingId = dayBookings[0].id;
    guestName = dayBookings[0].clientName;
    if (dayBookings.length >= Math.max(1, unitInventoryCount)) {
      status = 'booked';
    }
  }
  if (lockedNights?.has(iso)) status = 'booked';
  if (unitInventoryCount <= 0) status = "blocked";

  return {
    iso,
    status,
    priceUsd,
    ...(priceThb!=null?{priceThb}:{}),
    source,
    season:override?.seasonKey??season,
    label,
    bookingId,
    guestName,
  };
}

export function calculateAirbnbStayQuote(params: {
  destinationId?:string;
  checkInDate: string;
  nights: number;
  guestsCount: number;
  baseNightlyRate: number;
  rateCard?: PropertyRateCard;
  unitId?: string;
  propertyId?: string;
  unitName?: string;
  bookings?: BookingRecord[];
  unitInventoryCount?: number;
  thbPerUsd?: number;
}): AirbnbStayQuote {
  const {
    checkInDate,
    nights,
    guestsCount,
    baseNightlyRate,
    rateCard,
    unitId,
    propertyId,
    unitName,
    bookings = [],
    unitInventoryCount = 1,
    thbPerUsd,
  } = params;
  const fxRate = isValidThbPerUsd(thbPerUsd) ? thbPerUsd : getThbPerUsd();

  const safeNights = Math.max(1, Math.min(180, Math.round(nights || 1)));
  const bookedMap = buildBookedDatesMap({
    bookings,
    propertyId,
    unitName,unitId,
    prepBufferDays: rateCard?.prepBufferDays ?? 0,
    unitInventoryCount,
  });

  const nightIsos = enumerateNights(checkInDate, safeNights);
  const nightlyBreakdown: AirbnbStayQuote['nightlyBreakdown'] = [];
  const unavailableDates: string[] = [];
  const bookedDates: string[] = [];
  const blockedDates: string[] = [];

  let subtotalUsd = 0;

  for (const iso of nightIsos) {
    const info = getCanonicalDayInfo(iso, {
      baseNightlyRate,
      rateCard,
      unitId,
      bookedMap,
      unitInventoryCount,
      thbPerUsd: fxRate,
    });
    nightlyBreakdown.push({
      iso,
      priceUsd: info.priceUsd,
      ...(info.priceThb?{priceThb:info.priceThb}:{}),
      source: info.source,
      season: info.season,
    });
    subtotalUsd += info.priceUsd;
    if (info.status === 'booked') {
      bookedDates.push(iso);
      unavailableDates.push(iso);
    } else if (info.status === 'blocked') {
      blockedDates.push(iso);
      unavailableDates.push(iso);
    }
  }

  // Length-of-stay discount (Airbnb rule: highest applicable tier)
  let losDiscountType: AirbnbStayQuote['losDiscountType'] = null;
  let losDiscountPct = 0;
  // A discount named in the tariff table replaces the property-wide one, zero included.
  const tariff = tariffFor(rateCard, unitId);
  const weeklyPct = tariff.weeklyPct ?? rateCard?.weeklyDiscountPct ?? 0;
  const monthlyPct = tariff.monthlyPct ?? rateCard?.monthlyDiscountPct ?? 0;
  if (safeNights >= 90 && (rateCard?.quarterlyDiscountPct ?? 0) > 0) {
    losDiscountType = 'quarterly';
    losDiscountPct = rateCard?.quarterlyDiscountPct ?? 0;
  } else if (safeNights >= 28 && monthlyPct > 0) {
    losDiscountType = 'monthly';
    losDiscountPct = monthlyPct;
  } else if (safeNights >= 7 && weeklyPct > 0) {
    losDiscountType = 'weekly';
    losDiscountPct = weeklyPct;
  }

  // The length of the entire stay qualifies each night. A local zero disables the tier.
  const tier=safeNights>=28?'monthlyPct':safeNights>=7?'weeklyPct':null;
  let customTier=false;
  const thai=nightlyBreakdown.some(n=>n.priceThb!==undefined);
  const money=(n:AirbnbStayQuote['nightlyBreakdown'][number])=>thai?satang(n.priceThb??n.priceUsd*fxRate):n.priceUsd;
  const scale=thai?100*fxRate:1;
  const gross=nightlyBreakdown.reduce((sum,n)=>sum+money(n),0);
  subtotalUsd=gross/scale;
  const losUnits = Math.round(nightlyBreakdown.reduce((sum,night)=>{
    const local=tier?findOverrideForDate(rateCard?.dateOverrides,night.iso,unitScope(rateCard,unitId))?.[tier]:undefined;
    const useLocal=typeof local==='number'&&local>=0&&local<=95;
    if(useLocal)customTier=true;
    return sum+money(night)*(useLocal?local:losDiscountPct);
  },0)/100);
  const losDiscountUsd=losUnits/scale;
  if(customTier){
    losDiscountPct=subtotalUsd?Math.round(losDiscountUsd*10000/subtotalUsd)/100:0;
    losDiscountType=!losDiscountUsd?null:safeNights>=28?'monthly':'weekly';
  }
  const afterLosSubtotal = Math.max(1, subtotalUsd - losDiscountUsd);

  // Early-bird or Last-minute promotional discount
  const todayIso = destinationDay(params.destinationId);
  const daysUntilCheckIn = diffDaysIso(todayIso, checkInDate);
  let promoDiscountType: AirbnbStayQuote['promoDiscountType'] = null;
  let promoDiscountPct = 0;

  const earlyBirdDays = rateCard?.earlyBirdDaysAhead ?? 30;
  const lastMinDays = rateCard?.lastMinuteWithinDays ?? 7;

  if (
    (rateCard?.earlyBirdDiscountPct ?? 0) > 0 &&
    daysUntilCheckIn >= earlyBirdDays
  ) {
    promoDiscountType = 'early_bird';
    promoDiscountPct = rateCard?.earlyBirdDiscountPct ?? 0;
  } else if (
    (rateCard?.lastMinuteDiscountPct ?? 0) > 0 &&
    daysUntilCheckIn >= 0 &&
    daysUntilCheckIn <= lastMinDays
  ) {
    promoDiscountType = 'last_minute';
    promoDiscountPct = rateCard?.lastMinuteDiscountPct ?? 0;
  }

  const promoUnits=Math.round((thai?gross-losUnits:afterLosSubtotal)*promoDiscountPct/100);
  const promoDiscountUsd=promoUnits/scale;

  // Extra guest fee
  const feeUsd = (thb: number | undefined, usd: number | undefined) => thb !== undefined ? thb / fxRate : Math.max(0, usd ?? 0);
  const includedGuests = Math.max(1, tariff.includedGuests ?? rateCard?.includedGuests ?? 2);
  const extraGuestsCount = Math.max(0, Math.round(guestsCount) - includedGuests);
  const extraGuestFeePerNight = feeUsd(tariff.extraGuest, rateCard?.extraGuestFeePerNight);
  const extraGuestFeeTotal = extraGuestsCount * extraGuestFeePerNight * safeNights;

  const cleaningFee = feeUsd(tariff.cleaning, rateCard?.cleaningFee);
  const securityDeposit = feeUsd(tariff.deposit, rateCard?.securityDeposit);

  const totalThb=thai?Math.max(1,gross-losUnits-promoUnits+Math.round((extraGuestFeeTotal+cleaningFee)*scale))/100:undefined;
  const totalUsd = totalThb!==undefined?Math.round(totalThb*100/fxRate)/100:Math.max(
    1,
    Math.round(subtotalUsd - losDiscountUsd - promoDiscountUsd + extraGuestFeeTotal + cleaningFee)
  );

  const minNightsRequired = arrivalTerms(rateCard,checkInDate,unitId).minNights;
  const maxNightsAllowed = Math.max(1, rateCard?.minNights ?? 1, rateCard?.maxNights ?? 365);
  const notice = bookingNotice(rateCard,checkInDate,unitId,params.destinationId);
  const advanceNoticeDays = notice.days;

  return {
    nights: safeNights,
    nightlyBreakdown,
    subtotalUsd,
    avgNightlyUsd: thai?subtotalUsd/safeNights:Math.round(subtotalUsd / safeNights),
    losDiscountType,
    losDiscountPct,
    losDiscountUsd,
    promoDiscountType,
    promoDiscountPct,
    promoDiscountUsd,
    extraGuestsCount,
    extraGuestFeeTotal,
    cleaningFee,
    securityDeposit,
    ...(totalThb!==undefined?{totalThb}:{}),
    totalUsd,
    unavailableDates,
    bookedDates,
    blockedDates,
    minNightsRequired,
    maxNightsAllowed,
    belowMinNights: safeNights < minNightsRequired,
    aboveMaxNights: safeNights > maxNightsAllowed,
    violatesAdvanceNotice: notice.closed,
    advanceNoticeDays,
    seasonSummary: nightlyBreakdown[0]?.season??getSeasonForIso(checkInDate),
  };
}

export function buildMonthGrid(year: number, monthIndex0: number): Array<string | null> {
  const firstDay = new Date(year, monthIndex0, 1);
  const daysInMonth = new Date(year, monthIndex0 + 1, 0).getDate();
  // Monday-first grid: Mon=0 .. Sun=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: Array<string | null> = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(toIsoDate(new Date(year, monthIndex0, day)));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function findDateRangeOverlap(params: {
  bookings: BookingRecord[];
  targetId: string;
  startDate: string;
  daysOrNights: number;
  unitName?: string;
  unitInventoryCount?: number;
}): { hasConflict: boolean; conflictingDates: string[] } {
  const {
    bookings,
    targetId,
    startDate,
    daysOrDays,
  } = {
    bookings: params.bookings,
    targetId: params.targetId,
    startDate: params.startDate,
    daysOrDays: Math.max(1, Math.min(180, Math.round(params.daysOrNights || 1))),
  };
  if (!targetId || !/^\d{4}-\d{2}-\d{2}/.test(startDate)) {
    return { hasConflict: false, conflictingDates: [] };
  }
  const map = buildBookedDatesMap({
    bookings,
    propertyId: targetId,
    unitName: params.unitName,
    unitInventoryCount: params.unitInventoryCount ?? 1,
  });
  const cap = Math.max(0, params.unitInventoryCount ?? 1);
  const dates = enumerateNights(startDate, daysOrDays);
  const conflictingDates: string[] = [];
  for (const d of dates) {
    const existing = map.get(d) || [];
    if (existing.length >= cap) {
      conflictingDates.push(d);
    }
  }
  return {
    hasConflict: conflictingDates.length > 0,
    conflictingDates,
  };
}

