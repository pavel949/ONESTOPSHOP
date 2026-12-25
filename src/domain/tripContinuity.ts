import type {CustomerEnquiry} from '../types';

// Topic for the built-in airport request, not a provider or inventory listing.
export const AIRPORT_REQUEST_SERVICE_ID = 'myuno-hkt-airport-transfer';

type TripEnquiry = Pick<CustomerEnquiry,
  'id' | 'userId' | 'destinationId' | 'propertyId' | 'enquiryType' |
  'serviceId' | 'subjectTitle' | 'status' | 'relatedBookingId'>;

export function isAirportRequest(row: TripEnquiry) {
  if (row.enquiryType !== 'service_enquiry') return false;
  return row.serviceId === AIRPORT_REQUEST_SERVICE_ID ||
    (!row.serviceId && /^(?:трансфер|transfer)\s*·\s*(?:HKT\b|.+(?:→|->)\s*HKT\b)/iu.test(row.subjectTitle));
}

export function tripDateLabel(day: string | undefined, locale: string) {
  if (!day || !/^20\d\d-\d\d-\d\d$/.test(day)) return '';
  const date = new Date(day+'T00:00:00Z');
  if (!Number.isFinite(+date) || date.toISOString().slice(0,10)!==day) return '';
  return new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(date);
}
