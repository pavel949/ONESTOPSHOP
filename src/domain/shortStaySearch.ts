import type { BookingRecord, PropertyComplex } from '../types';
import {
  calculateAirbnbStayQuote,
  diffDaysIso,
} from '../utils/pricingCalendar';
import { minAllowedStayDays, stayRange } from './realEstate';
import { rentalProblem } from './rentalGuard';
import { listedUsd } from './checkoutPrice';
import { hasAmenities, hasAmenity } from './stayAmenities';

export function hasPool(values: string[]) {
  return hasAmenity(values, 'pool');
}

// Search uses the published inventory projection. Checkout rechecks live locks.
export function shortStayMatch(
  property: PropertyComplex,
  start: string,
  end: string,
  guests: number,
  beds: number,
  /** Chosen amenities; `true` is the older pool-only filter. */
  amenities: boolean | readonly string[],
  bookings: BookingRecord[],
) {
  if (!Number.isInteger(guests) || guests < 1 || !Number.isInteger(beds) || beds < 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return;
  const nights = diffDaysIso(start, end);
  if (
    !Number.isInteger(nights) || nights < 1 || !property.dealModes.includes('rent_short') ||
    nights < minAllowedStayDays(property.legal) ||
    nights > 180 ||
    stayRange(start, nights, 'days')?.end !== end
  )
    return;
  const wanted = Array.isArray(amenities) ? amenities : amenities ? ['pool'] : [];
  let best:
    | {
        unitId?: string;
        bedrooms: number;
        maxGuests: number;
        areaSqm: number;
        totalUsd: number;
        totalThb?: number;
        nights: number;
      }
    | undefined;
  for (const u of property.unitSummaries?.length
    ? property.unitSummaries
    : [undefined]) {
    const bedrooms = u?.bedrooms ?? property.bedrooms ?? 0;
    const capacity =
      u?.maxGuests ??
      property.maxGuests ??
      Math.max(2, (bedrooms || (u ? 1 : 2)) * 2);
    const rate = listedUsd(u ? u.pricePerNight : property.minPricePerNight);
    if (!rate || bedrooms < beds || capacity < guests) continue;
    if (!hasAmenities([...(property.amenities ?? []), ...(property.projectDetails?.guestAmenities ?? []), ...(u?.unitAmenities ?? []), u?.viewType ?? ''], wanted))
      continue;
    if (
      rentalProblem(
        start,
        nights,
        'days',
        u?.unitId,
        u,
        property.rateCard,
      )
    )
      continue;
    const quote = calculateAirbnbStayQuote({
      destinationId: property.destinationId,
      propertyId: property.id,
      unitId: u?.unitId,
      unitName: u?.name ?? property.title,
      unitInventoryCount: u?.availableCount ?? 1,
      baseNightlyRate: rate,
      rateCard: property.rateCard,
      checkInDate: start,
      nights,
      guestsCount: guests,
      bookings,
    });
    if (
      !Number.isFinite(quote.totalUsd) || quote.totalUsd <= 0 ||
      quote.aboveMaxNights ||
      quote.belowMinNights ||
      quote.violatesAdvanceNotice ||
      quote.unavailableDates.length
    )
      continue;
    if (!best || best.totalUsd > quote.totalUsd)
      best = {
        unitId: u?.unitId,
        bedrooms,
        maxGuests:capacity,
        areaSqm: u?.areaSqm ?? property.areaSqm ?? 0,
        totalUsd: quote.totalUsd,
        totalThb: quote.totalThb,
        nights,
      };
  }
  return best;
}
