import type { BookingRecord, PropertyComplex } from '../types';
import { stayRange } from './realEstate';
import { unitScope } from './tariffs';
import { addDaysToIso, findOverrideForDate } from '../utils/pricingCalendar';

export type OccupancyRow = {
  key: string;
  propertyId: string;
  unitId?: string;
  title: string;
  level: 0 | 1 | 2;
  /** Unit-nights in the period, without the nights closed in the calendar. */
  available: number;
  sold: number;
  /** Nights taken by a monthly lease or by a calendar imported from another site. */
  other: number;
  revenueUsd: number;
  occupancy: number | null;
  adrUsd: number | null;
  revparUsd: number | null;
  /** Bookings that name no unit of this property. They count for the property only. */
  unassigned: number;
};

type Cell = Pick<OccupancyRow, 'available' | 'sold' | 'other' | 'revenueUsd'>;
const none = (): Cell => ({ available: 0, sold: 0, other: 0, revenueUsd: 0 });
const add = (a: Cell, b: Cell): Cell => ({
  available: a.available + b.available,
  sold: a.sold + b.sold,
  other: a.other + b.other,
  revenueUsd: a.revenueUsd + b.revenueUsd,
});
const confirmed = (b: BookingRecord) => ['active', 'escrow', 'completed'].includes(b.status) && b.calendarDecision !== 'unavailable';

function finish(head: Pick<OccupancyRow, 'key' | 'propertyId' | 'unitId' | 'title' | 'level' | 'unassigned'>, c: Cell): OccupancyRow {
  return {
    ...head,
    ...c,
    revenueUsd: Math.round(c.revenueUsd * 100) / 100,
    occupancy: c.available ? Math.min(1, (c.sold + c.other) / c.available) : null,
    adrUsd: c.sold ? c.revenueUsd / c.sold : null,
    revparUsd: c.available ? c.revenueUsd / c.available : null,
  };
}

/**
 * Nights sold, average night price and revenue per available night for one month,
 * for the property, its categories and its units. A stay is split by night, so a
 * booking that crosses a month end is counted in both months.
 */
export function occupancyReport(properties: PropertyComplex[], bookings: BookingRecord[], month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const first = month + '-01';
  const days: string[] = [];
  for (let d = first; d.startsWith(month); d = addDaysToIso(d, 1)) days.push(d);
  const until = addDaysToIso(days[days.length - 1], 1);

  const groups = properties.flatMap((p) => {
    if (!p.dealModes?.includes('rent_short')) return [];
    const card = p.rateCard;
    const listed = p.unitSummaries ?? [];
    const known = new Set(listed.map((u) => u.unitId));
    const units = listed.length ? listed.map((u) => ({ id: u.unitId as string | undefined, title: u.name, count: Math.max(0, u.availableCount ?? 1) }))
      : [{ id: undefined as string | undefined, title: p.title, count: 1 }];
    const cells = new Map(units.map((u) => {
      const cell = none();
      for (const day of days) {
        const rule = findOverrideForDate(card?.dateOverrides, day, unitScope(card, u.id));
        if (rule?.blocked && !rule.id?.startsWith('ical_')) continue;
        cell.available += u.count;
        if (rule?.blocked) cell.other += u.count;
      }
      return [u.id ?? '', cell] as const;
    }));
    const loose = none();
    let unassigned = 0;
    for (const b of bookings) {
      if (b.stayId !== p.id || !confirmed(b)) continue;
      const r = stayRange(b.checkInDate, b.durationMonths, b.durationUnit ?? 'months');
      if (!r || r.end <= first || r.start >= until) continue;
      const nights = days.filter((d) => d >= r.start && d < r.end).length;
      const target = listed.length ? (b.unitId && known.has(b.unitId) ? cells.get(b.unitId)! : loose) : cells.get('')!;
      if (target === loose) unassigned++;
      if (b.durationUnit === 'days') {
        target.sold += nights;
        if (Number.isFinite(b.totalAmount) && b.totalAmount > 0) target.revenueUsd += (b.totalAmount / b.durationMonths) * nights;
      } else target.other += nights;
    }
    const total = [...cells.values()].reduce(add, loose);
    const rows = [finish({ key: p.id, propertyId: p.id, title: p.title, level: 0, unassigned }, total)];
    if (listed.length) {
      const parent = (id: string) => unitScope(card, id)[1];
      const row = (u: (typeof units)[number], level: 1 | 2, cell: Cell) =>
        finish({ key: p.id + '/' + u.id, propertyId: p.id, unitId: u.id, title: u.title, level, unassigned: 0 }, cell);
      for (const u of units) {
        const up = parent(u.id!);
        if (up && known.has(up)) continue;
        const children = units.filter((x) => x !== u && parent(x.id!) === u.id);
        rows.push(row(u, 1, [u, ...children].map((x) => cells.get(x.id!)!).reduce(add, none())));
        for (const x of children) rows.push(row(x, 2, cells.get(x.id!)!));
      }
    }
    return [{ rows, sort: total.revenueUsd }];
  });
  return groups.sort((a, b) => b.sort - a.sort).flatMap((g) => g.rows);
}

/** One line for the whole portfolio, from the property rows only. */
export function occupancyTotal(rows: OccupancyRow[]) {
  return finish({ key: 'total', propertyId: '', title: '', level: 0, unassigned: rows.reduce((n, r) => n + r.unassigned, 0) },
    rows.filter((r) => r.level === 0).reduce<Cell>(add, none()));
}
