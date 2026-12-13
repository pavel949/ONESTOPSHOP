import type { Deal, DealEntry, DealEntryKind, DealEntryStatus, DealStage } from '../types';
import { DEAL_STAGES } from './deals';

/**
 * The buyer's deal room: payments, meetings, documents, handover and notes in one model.
 * Pure functions; the service writes, the buyer screen and the admin screen both read these.
 */

export const ENTRY_KINDS: DealEntryKind[] = ['payment', 'meeting', 'document', 'handover', 'note'];

export const ENTRY_KIND_LABEL: Record<DealEntryKind, { ru: string; en: string }> = {
  payment: { ru: 'Платёж', en: 'Payment' },
  meeting: { ru: 'Встреча', en: 'Meeting' },
  document: { ru: 'Документ', en: 'Document' },
  handover: { ru: 'Приёмка', en: 'Handover' },
  note: { ru: 'Сообщение', en: 'Message' },
};

export const ENTRY_STATUS_LABEL: Record<DealEntryStatus, { ru: string; en: string }> = {
  due: { ru: 'К оплате', en: 'Due' },
  paid: { ru: 'Оплачен', en: 'Paid' },
  open: { ru: 'Открыт', en: 'Open' },
  done: { ru: 'Готово', en: 'Done' },
};

/** Statuses that make sense for a kind; everything else has none. */
export function statusesFor(kind: DealEntryKind): DealEntryStatus[] {
  if (kind === 'payment') return ['due', 'paid'];
  if (kind === 'handover') return ['open', 'done'];
  return [];
}

export function defaultStatusFor(kind: DealEntryKind): DealEntryStatus | undefined {
  return statusesFor(kind)[0];
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const clamp = (v: string | undefined, max: number): string => (v ?? '').trim().slice(0, max);
const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
const isHttps = (u: string): boolean => /^https:\/\/\S+$/.test(u) && u.length <= 500;

export interface EntryInput {
  kind: DealEntryKind;
  title: string;
  titleRu?: string;
  body?: string;
  bodyRu?: string;
  date: string;
  amountUsd?: number;
  status?: DealEntryStatus;
  url?: string;
}

/** Validates and cleans one entry. Throws a readable message for the admin; never saves guesses. */
export function buildEntryBody(id: string, deal: Pick<Deal, 'id' | 'userId' | 'ownerId' | 'projectId'>, input: EntryInput): DealEntry {
  if (!ENTRY_KINDS.includes(input.kind)) throw new Error('kind');
  if (!ISO.test(input.date)) throw new Error('Укажите дату');
  const title = clamp(input.title, 120) || clamp(input.titleRu, 120);
  if (!title) throw new Error('Укажите название');
  const out: DealEntry = {
    id: cleanId(id),
    dealId: cleanId(deal.id),
    userId: cleanId(deal.userId),
    ownerId: cleanId(deal.ownerId),
    projectId: cleanId(deal.projectId),
    kind: input.kind,
    title,
    date: input.date,
  };
  if (input.titleRu) out.titleRu = clamp(input.titleRu, 120);
  if (input.body) out.body = clamp(input.body, 1500);
  if (input.bodyRu) out.bodyRu = clamp(input.bodyRu, 1500);
  if (input.kind === 'payment') {
    const a = Number(input.amountUsd);
    if (!Number.isFinite(a) || a <= 0 || a > 1e9) throw new Error('Укажите сумму платежа');
    if (Math.round(a * 100) / 100 !== a) throw new Error('Укажите сумму с точностью до цента');
    out.amountUsd = a;
  }
  const allowed = statusesFor(input.kind);
  if (allowed.length) out.status = input.status && allowed.includes(input.status) ? input.status : allowed[0];
  if (input.url) {
    if (!isHttps(input.url)) throw new Error('Ссылка должна начинаться с https://');
    out.url = input.url;
  }
  if (input.kind === 'document' && !out.url) throw new Error('Для документа нужен файл или ссылка');
  return out;
}

export function localizedEntry(e: DealEntry, lang: 'ru' | 'en'): { title: string; body?: string } {
  return lang === 'ru'
    ? { title: e.titleRu || e.title, body: e.bodyRu || e.body }
    : { title: e.title || e.titleRu || '', body: e.body || e.bodyRu };
}

/** Newest first for the feed, soonest first for the schedule. */
export function sortEntries(entries: DealEntry[], order: 'newest' | 'soonest'): DealEntry[] {
  const cmp = (a: DealEntry, b: DealEntry) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  return [...entries].sort((a, b) => (order === 'newest' ? cmp(b, a) : cmp(a, b)));
}

export const entriesOfKind = (entries: DealEntry[], kind: DealEntryKind): DealEntry[] => entries.filter((e) => e.kind === kind);

export interface PaymentSummary {
  scheduledUsd: number;
  paidUsd: number;
  remainingUsd: number;
  /** Share of the agreed price (or, without one, of the schedule) that is paid, 0..100. */
  paidPct: number;
  next?: DealEntry;
  overdue: DealEntry[];
}

/** Totals for the payments tab. Overdue = still due and the date is before `today` (yyyy-mm-dd). */
export function paymentSummary(entries: DealEntry[], agreedPriceUsd: number | undefined, today: string): PaymentSummary {
  const pays = entriesOfKind(entries, 'payment');
  const scheduledUsd = pays.reduce((s, p) => s + Math.round((p.amountUsd ?? 0) * 100), 0) / 100;
  const paidUsd = pays.filter((p) => p.status === 'paid').reduce((s, p) => s + Math.round((p.amountUsd ?? 0) * 100), 0) / 100;
  const base = agreedPriceUsd && agreedPriceUsd > 0 ? agreedPriceUsd : scheduledUsd;
  const unpaid = sortEntries(pays.filter((p) => p.status !== 'paid'), 'soonest');
  return {
    scheduledUsd,
    paidUsd,
    remainingUsd: Math.max(0, Math.round((base - paidUsd) * 100) / 100),
    paidPct: base > 0 ? Math.min(100, Math.round((paidUsd / base) * 100)) : 0,
    next: unpaid[0],
    overdue: unpaid.filter((p) => p.date < today),
  };
}

export function handoverProgress(entries: DealEntry[]): { done: number; total: number } {
  const items = entriesOfKind(entries, 'handover');
  return { done: items.filter((e) => e.status === 'done').length, total: items.length };
}

/** Stages shown to the buyer, in order, with what each one means for them. */
export const BUYER_STAGES: DealStage[] = DEAL_STAGES.filter((s) => s !== 'lost');

export const BUYER_STAGE_HELP: Record<Exclude<DealStage, 'lost'>, { ru: string; en: string }> = {
  inquiry: { ru: 'Мы получили заявку и подбираем варианты.', en: 'We have your request and are lining up options.' },
  viewing: { ru: 'Согласуем осмотр или онлайн-показ.', en: 'We are arranging a viewing or an online tour.' },
  reserved: { ru: 'Юнит закреплён за вами. Дальше договор.', en: 'The unit is held for you. The contract is next.' },
  contract: { ru: 'Договор подписывается. Открыты новости для владельцев.', en: 'The contract is being signed. Owners-only news is open.' },
  paying: { ru: 'Идут платежи по графику застройщика.', en: 'Payments are running on the developer schedule.' },
  handover: { ru: 'Приёмка: проверяем недочёты и документы.', en: 'Handover: we check snags and papers.' },
  closed: { ru: 'Сделка завершена. Дальше аренда или управление.', en: 'The deal is complete. Rental or management comes next.' },
};

/** Index of the deal's stage among the buyer's steps; a lost deal has none. */
export function buyerStageIndex(stage: DealStage): number {
  return BUYER_STAGES.indexOf(stage);
}

/** Today as yyyy-mm-dd, local time. */
export function todayLocal(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}
