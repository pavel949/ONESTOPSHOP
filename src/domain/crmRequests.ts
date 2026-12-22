import type { EmergencyRequest } from '../types';

export function activeAssistanceRequests<T extends Pick<EmergencyRequest, 'userId' | 'status'>>(
  requests: readonly T[],
  userId: string,
): T[] {
  return requests.filter(
    (request) =>
      request.userId === userId &&
      (request.status === 'new' || request.status === 'dispatched' || request.status === 'on_site'),
  );
}

type StayRequest = Pick<import('../types').CustomerEnquiry,
  'enquiryType'|'unitName'|'checkInDate'|'checkOutDate'|'guests'>

export function staySummary(row: StayRequest, t: (ru:string,en:string)=>string = ru=>ru) {
  if (row.enquiryType !== 'booking_inquiry' || (!row.unitName && !row.checkOutDate)) return ''
  const {unitName,checkInDate:start,checkOutDate:end,guests} = row
  const day = (s?:string) => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN
    const ms = Date.parse(s)
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===s ? ms : NaN
  }
  const nights = (day(end)-day(start))/86400000
  return [
    unitName,
    start && t('Заезд ','Check-in ')+start,
    end && t('Выезд ','Check-out ')+end,
    nights>0 && t('Ночей ','Nights ')+nights,
    guests && t('Гостей ','Guests ')+guests,
  ].filter(Boolean).join(' · ')
}
