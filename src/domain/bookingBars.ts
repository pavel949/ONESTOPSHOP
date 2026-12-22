import type { BookingRecord } from '../types';
import { stayRange } from './realEstate';

export type BookingSegment = {
  booking: BookingRecord;
  start: string;
  end: string;
  first: number;
  last: number;
  lane: number;
  fromPrevious: boolean;
  toNext: boolean;
};

// Consume the same unit-scoped occupancy as the price grid. Never turn
// housekeeping buffers into extra nights on the guest's reservation.
export function weekSegments(
  cells: (string | null)[],
  occupied: Map<string, BookingRecord[]>,
) {
  const segments = new Map<string, BookingSegment>();
  for (const [column, date] of cells.entries()) {
    if (!date) continue;
    for (const booking of occupied.get(date) ?? []) {
      if (booking.status === 'cancelled') continue;
      let segment = segments.get(booking.id);
      if (!segment) {
        const range = stayRange(
          booking.checkInDate,
          booking.durationMonths,
          booking.durationUnit ?? 'months',
        );
        if (!range || date < range.start || date >= range.end) continue;
        segment = {
          booking,
          start: range.start,
          end: range.end,
          first: column,
          last: column,
          lane: 0,
          fromPrevious: date > range.start,
          toNext: false,
        };
        segments.set(booking.id, segment);
      }
      if (date < segment.end) {
        segment.last = column;
        segment.toNext = Date.parse(segment.end) - Date.parse(date) > 86400000;
      }
    }
  }
  const bars = [...segments.values()].sort(
    (a, b) =>
      a.first - b.first ||
      a.start.localeCompare(b.start) ||
      b.last - a.last ||
      a.booking.id.localeCompare(b.booking.id),
  );
  const laneEnds: number[] = [];
  for (const bar of bars) {
    const available = laneEnds.findIndex((last) => last < bar.first);
    bar.lane = available < 0 ? laneEnds.length : available;
    laneEnds[bar.lane] = bar.last;
  }
  return bars;
}
