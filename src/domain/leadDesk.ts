// Response clock for incoming requests. Working hours are Phuket time (UTC+7, no DST).
// Minutes outside working hours do not count, so a request at 23:00 is due the next morning.
export type LeadState = 'open' | 'taken' | 'answered' | 'closed'
export type Lead = {
  id: string; key: string; kind: 'stay' | 'service' | 'experience' | 'purchase' | 'help' | 'partner' | 'table' | 'time' | 'event'; destinationId: string
  state: LeadState; createdAt: number; level: number; nextAt?: number
  takenAt?: number; takenBy?: string; answeredAt?: number; answeredBy?: string
  /** Set for a request to buy a listed home: it lives with its deal, not in the CRM thread. */
  source?: 'investmentInquiries'; title?: string; amountUsd?: number
}
export type Operator = {telegramId: string; name: string; uid: string}
export type DeskSettings = {
  takeMinutes: number; replyMinutes: number; open: string; close: string
  emails: string[]; operators: Operator[]
}
export const defaultDesk = (email: string): DeskSettings => ({
  takeMinutes: 15, replyMinutes: 30, open: '09:00', close: '21:00', emails: [email], operators: [],
})

/** Where a purchase request stands. The deal decides; the status of the request only matters until the deal moves. */
export function purchaseState(inquiry?: {status?: unknown}, deal?: {stage?: unknown}): LeadState {
  if (deal?.stage === 'lost') return 'closed'
  if (deal && deal.stage !== 'inquiry') return 'answered'
  if (!inquiry || inquiry.status === 'closed') return 'closed'
  return inquiry.status === 'reserved' ? 'answered' : inquiry.status === 'in_review' ? 'taken' : 'open'
}

const MIN = 60000, DAY = 86400000, ZONE = 7 * 3600000
const clock = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3))
type Hours = Pick<DeskSettings, 'open' | 'close'>

const window = (at: number, h: Hours) => {
  const midnight = Math.floor((at + ZONE) / DAY) * DAY - ZONE
  return {from: midnight + clock(h.open) * MIN, to: midnight + clock(h.close) * MIN, next: midnight + DAY + clock(h.open) * MIN}
}

/** The moment `minutes` of working time after `start`. */
export function workingDue(start: number, minutes: number, h: Hours): number {
  let at = start, left = minutes * MIN
  for (;;) {
    const day = window(at, h)
    if (at < day.from) at = day.from
    if (at < day.to && left <= day.to - at) return at + left
    if (at < day.to) left -= day.to - at
    at = day.next
  }
}

/** Working minutes between two moments. */
export function workingMinutes(from: number, until: number, h: Hours): number {
  let total = 0
  for (let at = from; at < until;) {
    const day = window(at, h)
    total += Math.max(0, Math.min(until, day.to) - Math.max(at, day.from))
    at = day.next
  }
  return Math.round(total / MIN)
}

/** Reminder due now, and when to look again. Two reminders before someone takes it, one after. */
export function nextReminder(lead: Lead, s: DeskSettings, now: number): {due: boolean; nextAt: number | null} {
  const steps = lead.state === 'open' ? [workingDue(lead.createdAt, s.takeMinutes, s), workingDue(lead.createdAt, s.takeMinutes * 2, s)]
    : lead.state === 'taken' ? [workingDue(lead.takenAt ?? lead.createdAt, s.replyMinutes, s)] : []
  const at = steps[lead.level]
  if (at === undefined) return {due: false, nextAt: null}
  if (now < at) return {due: false, nextAt: at}
  return {due: true, nextAt: steps[lead.level + 1] ?? null}
}

export function deskStats(leads: Lead[], s: DeskSettings) {
  const answered = leads.filter(l => l.answeredAt !== undefined)
  const times = answered.map(l => workingMinutes(l.createdAt, l.answeredAt!, s)).sort((a, b) => a - b)
  const mid = Math.floor(times.length / 2)
  return {
    total: leads.length,
    answered: answered.length,
    waiting: leads.filter(l => l.state === 'open' || l.state === 'taken').length,
    medianMinutes: times.length ? (times.length % 2 ? times[mid] : Math.round((times[mid - 1] + times[mid]) / 2)) : null,
    onTimePct: times.length ? Math.round(100 * times.filter(m => m <= s.takeMinutes).length / times.length) : null,
  }
}

const time = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const minutes = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 1440
/** Throws on anything the clock could not run on. */
export function readDesk(value: unknown): DeskSettings {
  const v = (value ?? {}) as Record<string, unknown>
  if (!minutes(v.takeMinutes) || !minutes(v.replyMinutes)) throw Error('minutes')
  if (!time(v.open) || !time(v.close) || clock(v.close) - clock(v.open) < 60) throw Error('hours')
  const emails = v.emails, operators = v.operators
  if (!Array.isArray(emails) || !emails.length || emails.length > 10 ||
    !emails.every(e => typeof e === 'string' && e.length <= 160 && /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(e))) throw Error('emails')
  if (!Array.isArray(operators) || operators.length > 30) throw Error('operators')
  const people = operators.map(raw => {
    const {telegramId, name, uid} = (raw ?? {}) as Record<string, unknown>
    if (typeof telegramId !== 'string' || !/^\d{3,20}$/.test(telegramId) || typeof name !== 'string' || !name.trim() || name.length > 60 ||
      typeof uid !== 'string' || !/^[A-Za-z0-9_-]{0,128}$/.test(uid)) throw Error('operators')
    return {telegramId, name: name.trim(), uid}
  })
  if (new Set(people.map(p => p.telegramId)).size !== people.length) throw Error('operators')
  return {takeMinutes: v.takeMinutes, replyMinutes: v.replyMinutes, open: v.open, close: v.close,
    emails: [...new Set(emails as string[])], operators: people}
}
