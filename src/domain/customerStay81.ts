import type { BookingRecord } from '../types';

// Availability checks need the full inventory queue. A customer-facing selector must not use it.
export function customerStays(
  rows: BookingRecord[],
  uid: string | undefined,
  destination: string,
) {
  if (!uid) return [];
  return rows.filter(
    (row) =>
      row.userId === uid &&
      row.destinationId === destination &&
      row.status !== 'cancelled' &&
      row.calendarDecision !== 'unavailable' &&
      (!row.verticalKey ||
        row.verticalKey === 'short_term_rental' ||
        row.verticalKey === 'long_term_rental'),
  );
}
