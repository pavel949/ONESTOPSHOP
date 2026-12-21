import type { BookingRecord } from '../types';
import { needsCalendarReview } from './financialSummary';

// Visits belong to the host calendar. Order review covers every vertical.
export function adminOrderScope(bookings: BookingRecord[], destination: string, synced: boolean) {
  const regionalBookings = bookings.filter(b => b.destinationId === destination);
  return {
    regionalBookings,
    pendingBookingsCount: synced ? regionalBookings.filter(needsCalendarReview).length : undefined,
  };
}
