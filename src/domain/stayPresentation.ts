import type { PropertyClass } from '../types';

export type StayBookingMode = 'instant' | 'request';

export function bookingModeFor(instantBook: boolean, hasLiveMatch: boolean): StayBookingMode {
  return instantBook && hasLiveMatch ? 'instant' : 'request';
}

export function bookingModeCopy(mode: StayBookingMode): { ru: string; en: string } {
  return mode === 'instant'
    ? { ru: 'Мгновенное бронирование', en: 'Instant booking' }
    : { ru: 'Бронирование по запросу', en: 'Request availability' };
}

export function bookingActionCopy(mode: StayBookingMode): { ru: string; en: string } {
  return mode === 'instant'
    ? { ru: 'Забронировать сейчас', en: 'Book now' }
    : { ru: 'Запросить доступность', en: 'Request to book' };
}

export function propertyClassCopy(propertyClass: PropertyClass): { ru: string; en: string } {
  switch (propertyClass) {
    case 'condo':
    case 'serviced_apartment':
      return { ru: 'Кондо', en: 'Condo' };
    case 'villa':
      return { ru: 'Вилла', en: 'Villa' };
    case 'resort':
      return { ru: 'Резорт', en: 'Resort' };
    case 'hotel':
      return { ru: 'Отель', en: 'Hotel' };
    default:
      return { ru: 'Жильё', en: 'Stay' };
  }
}

export function inventoryCopy(propertyClass: PropertyClass, roomCategory: boolean): { ru: string; en: string } {
  if (roomCategory || propertyClass === 'hotel' || propertyClass === 'resort') {
    return { ru: 'Категория номера', en: 'Room category' };
  }
  return propertyClass === 'villa'
    ? { ru: 'Отдельная вилла', en: 'Private villa' }
    : { ru: 'Отдельный юнит', en: 'Individual unit' };
}

export function staySearchParams(search: string, arrival: string, departure: string, guests: number): string {
  const params = new URLSearchParams(search);
  if (arrival) params.set('arrival', arrival);
  if (departure) params.set('departure', departure);
  if (Number.isFinite(guests) && guests > 0) params.set('stayGuests', String(guests));
  return params.toString();
}
