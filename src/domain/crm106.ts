import type { CustomerEnquiry, BookingRecord, Invoice } from '../types';
export type Phase = 'a' | 'b' | 'c' | 'd';
export type Stage = Phase | 'won' | 'lost';
export type Pipeline = { rev: number; order: Phase[] } & Record<
  Phase,
  { title: string; chance: number }
>;
export const initial: Pipeline = {
  rev: 0,
  order: ['a', 'b', 'c', 'd'],
  a: { title: 'Квалификация', chance: 10 },
  b: { title: 'Подбор', chance: 30 },
  c: { title: 'Предложение', chance: 60 },
  d: { title: 'Согласование', chance: 85 },
};
export const stages = (p: Pipeline): Stage[] => [...p.order, 'won', 'lost'];
export const title = (p: Pipeline, s: Stage) =>
  s === 'won' ? 'Выиграно' : s === 'lost' ? 'Отказ' : p[s].title;
export const active = (s: Stage): s is Phase => s !== 'won' && s !== 'lost';
export type Opportunity = {
  rev: number;
  userId: string;
  destinationId: string;
  assigned: string;
  stage: Stage;
  source: string;
  amount: number;
  currency: 'THB' | 'USD';
  action: string;
  due: string;
  note: string;
  reason: string;
};
export function draft(r: CustomerEnquiry, p: Pipeline): Opportunity {
  return {
    rev: 0,
    userId: r.userId,
    destinationId: r.destinationId,
    assigned: '',
    stage: p.order[0],
    source: '',
    amount: 0,
    currency: 'THB',
    action: '',
    due: '',
    note: '',
    reason: '',
  };
}
export function totals(items: Opportunity[], p: Pipeline, currency: string) {
  let pipeline = 0,
    forecast = 0;
  for (const d of items)
    if (d.currency === currency && active(d.stage)) {
      pipeline += d.amount;
      forecast += Math.round((d.amount * p[d.stage].chance) / 100);
    }
  return { pipeline, forecast };
}
export function linked(
  r: CustomerEnquiry,
  bookings: BookingRecord[],
  invoices: Invoice[],
) {
  const booking = bookings.find(
    (b) =>
      b.id === r.relatedBookingId &&
      b.userId === r.userId &&
      b.destinationId === r.destinationId,
  );
  return {
    booking,
    bills: !booking
      ? []
      : invoices.filter(
          (i) =>
            i.referenceId === booking.id &&
            i.userId === r.userId &&
            i.destinationId === r.destinationId &&
            i.payeeId === booking.stayOwnerId &&
            i.billingType === 'rental',
        ),
  };
}
