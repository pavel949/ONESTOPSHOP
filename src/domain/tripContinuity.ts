import type {BookingRecord, CustomerEnquiry, ServiceTicket} from '../types';
import {destinationDay} from './destinationClock';

export const LAYANTARA_STAY_ID = 'layantara-villa-resort';
// Topic for the built-in airport request, not a provider or inventory listing.
export const AIRPORT_REQUEST_SERVICE_ID = 'myuno-hkt-airport-transfer';

type ArrivalRecord = Pick<BookingRecord,
  'id' | 'userId' | 'destinationId' | 'stayId' | 'status' | 'checkInDate' |
  'guestsCount' | 'calendarDecision' | 'departedAt'>;
type TripEnquiry = Pick<CustomerEnquiry,
  'id' | 'userId' | 'destinationId' | 'propertyId' | 'enquiryType' |
  'serviceId' | 'subjectTitle' | 'status' | 'relatedBookingId'>;
type TripTicket = Pick<ServiceTicket,
  'id' | 'userId' | 'destinationId' | 'status' | 'relatedBookingId' | 'category'>;

export function layantaraArrival(booking: ArrivalRecord | undefined, uid: string | undefined, city: string, now = new Date()) {
  if (!booking || !uid || city !== 'phuket' || booking.destinationId !== city ||
      booking.userId !== uid || booking.stayId !== LAYANTARA_STAY_ID || booking.status !== 'active' ||
      booking.calendarDecision === 'unavailable' || booking.departedAt) return;
  const day = booking.checkInDate;
  if (!/^20\d\d-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day || day < destinationDay(city, now)) return;
  const people = booking.guestsCount;
  // Do not silently substitute a smaller vehicle for an oversized party.
  if (people != null && (!Number.isSafeInteger(people) || people < 1 || people > 8)) return;
  return {arrival: day, people};
}

export function isAirportRequest(row: TripEnquiry) {
  if (row.enquiryType !== 'service_enquiry') return false;
  return row.serviceId === AIRPORT_REQUEST_SERVICE_ID ||
    (!row.serviceId && /^(?:трансфер|transfer)\s*·\s*(?:HKT\b|.+(?:→|->)\s*HKT\b)/iu.test(row.subjectTitle));
}

export function forPhuketTrip<E extends TripEnquiry, T extends TripTicket>(
  enquiries: readonly E[], tickets: readonly T[], uid: string, city: string,
) {
  const owned = (row: {userId: string; destinationId: string}) => Boolean(uid) &&
    city === 'phuket' && row.userId === uid && row.destinationId === city;
  return {
    stays: enquiries.filter(row => owned(row) && row.enquiryType === 'booking_inquiry' && row.propertyId === LAYANTARA_STAY_ID),
    transfers: enquiries.filter(row => owned(row) && isAirportRequest(row)),
    tickets: tickets.filter(row => owned(row) &&
      /^(?:airport[ _-]?)?transfers?(?:[ _-]airport)?$|^трансфер$/iu.test(row.category?.trim())),
  };
}

export function tripDateLabel(day: string | undefined, locale: string) {
  if (!day || !/^20\d\d-\d\d-\d\d$/.test(day)) return '';
  const date = new Date(day+'T00:00:00Z');
  if (!Number.isFinite(+date) || date.toISOString().slice(0,10)!==day) return '';
  return new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(date);
}
