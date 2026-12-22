import { enumLabel } from '../utils/enumLabels';
export const sources = {
  enquiries: 'Обращения',
  crmLeads: 'Этап отношений',
  bookings: 'Бронирования',
  directOrders: 'Заказы у поставщиков',
  slotReservations: 'Запись по времени',
  serviceTickets: 'Услуги',
  investmentInquiries: 'Заявки на покупку',
  deals: 'Сделки',
  invoices: 'Счета',
} as const;
export type Source = keyof typeof sources;
export type Row = Record<string, unknown> & { id: string };
export type Group = {
  source: Source;
  rows: Row[];
  cursor: string | null;
  error?: boolean;
};
export const validId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
export const str = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';
export const clientKey = (r: Row) => str(r.userId || r.uid);
export const name = (r: Row) =>
  str(r.displayName) || str(r.name) || str(r.clientName) || 'Без имени';
export const label = (r: Row) =>
  str(r.subjectTitle) ||
  str(r.stayTitle) ||
  str(r.providerName) ||
  str(r.propertyTitle) ||
  str(r.projectTitle) ||
  str(r.title) ||
  str(r.referenceId) ||
  name(r);
export const status = (r: Row) =>
  r.cancelledAt
    ? 'cancelled'
    : str(r.pipelineStage || r.stage || r.status || r.currentRole);
export function displayStatus(key: string) {
  const labels: Record<string, string> = {
    lead: 'Новая заявка',
    contacted: 'Связались',
    negotiation: 'Переговоры',
    requested: 'Запрошено',
    confirmed: 'Подтверждено',
    accepted: 'Принято',
    received: 'Поставщик получил оплату',
    escrow: 'На удержании',
    tourist: 'Турист',
    owner: 'Собственник',
    provider: 'Поставщик',
    investor: 'Инвестор',
    expat: 'Резидент',
    admin: 'Администратор',
    inquiry: 'Запрос',
    handover: 'Передача объекта',
    lost: 'Сделка не состоялась',
  };
  return Object.hasOwn(labels, key) ? labels[key] : enumLabel(key, (ru) => ru);
}
export function millis(v: unknown) {
  if (
    typeof v === 'object' &&
    v &&
    'toMillis' in v &&
    typeof v.toMillis === 'function'
  )
    return Number(v.toMillis()) || 0;
  const n = typeof v === 'number' ? v : Date.parse(str(v));
  return Number.isFinite(n) && Math.abs(n) < 8.64e15 ? n : 0;
}
export function timeline(groups: Group[], filter: string) {
  return groups
    .filter((s) => !filter || s.source === filter)
    .flatMap(({ source, rows }) =>
      rows.map((row) => ({
        source,
        row,
        time: millis(row.updatedAt) || millis(row.createdAt),
      })),
    )
    .sort((a, b) => b.time - a.time);
}
export function matches(r: Row, q: string, stage: string) {
  const input = q.trim().toLowerCase();
  return (
    (!stage || stage === status(r)) &&
    [
      clientKey(r),
      r.id,
      name(r),
      r.email,
      r.clientEmail,
      r.clientPhone,
      label(r),
    ].some((v) => str(v).toLowerCase().includes(input))
  );
}
