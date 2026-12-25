/** Days are «2027-01-08»; a night belongs to the day it starts. */
const DAY = 86400000
type Range = {from: string; until: string}
type Taken = ((night: string) => boolean) | undefined

export function shiftDay(day: string, days: number, months = 0): string {
  const date = new Date(day + 'T00:00:00Z')
  if (months) {
    const wanted = date.getUTCDate()
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth() + months)
    date.setUTCDate(Math.min(wanted, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()))
  }
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
/** Which taps and keys on a date field open the calendar; the rest is typing. */
export const opensPicker = (e: {type: string; key?: string; altKey?: boolean}) =>
  e.type === 'click' || ['Enter', ' ', 'F4'].includes(e.key || '') || !!e.altKey && e.key === 'ArrowDown'
export const nightsBetween = (from: string, until: string) => Math.round((Date.parse(until) - Date.parse(from)) / DAY)

/** The first booked night after the start: the latest day a guest can leave. Empty when nothing is in the way. */
export function firstTaken(from: string, max: number, taken: Taken): string {
  if (!taken) return ''
  for (let i = 1; i <= max; i++) {
    const day = shiftDay(from, i)
    if (taken(day)) return day
  }
  return ''
}

/** What a tap on a day does: the first one starts the period, the second one ends it, anything impossible starts anew. */
export function pickDay(range: Range, day: string, max: number, taken?: (night: string) => boolean): Range {
  const fresh = {from: day, until: ''}
  if (!range.from || range.until || day <= range.from || nightsBetween(range.from, day) > max) return taken?.(day) ? range : fresh
  const edge = firstTaken(range.from, max, taken)
  return edge && day > edge ? fresh : {from: range.from, until: day}
}
