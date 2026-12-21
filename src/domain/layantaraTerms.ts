import {priceDeal} from './commercialTerms'
// Commercial terms for Layantara Villa Resort. They are operator data, edited by staff in the
// admin and stored in commercialTerms/layantara, which only staff and the server can read.
// Code holds the validation and the formula; the markup, the source and the rate windows are data.
// Without valid terms the markup is null and every guest price is "price on request".
export const LAYANTARA_TERMS_ID = 'layantara'

/** Column labels of the partner sheet "Daily Net Rates" (B5:I13), in sheet order. */
export const RATE_COLUMNS = ['November / March', 'High Base', 'February', 'EDC', 'Peak', 'Shoulder', 'Green'] as const

/** One dated window mapped to a column label of the partner sheet. */
export type RateWindow = {from: string; until: string; column: string}

export type LayantaraTerms = {
  supplier: string
  source: string
  /** Date the operator last confirmed these rates with the supplier (YYYY-MM-DD). */
  verifiedAt: string
  /** Platform markup on the partner net, in whole percent. Guest price = round(net × (100 + markup) / 100). */
  markupPercent: number
  /** Explicit windows replace the built-in schedule in full. Null keeps the built-in verified schedule. Gaps are quoted on request. */
  ratePeriods: RateWindow[] | null
}

/** Whole-percent markup, or null when no valid terms exist: price on request. */
export type Markup = number | null

const isDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const d = new Date(value)
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
}
const text = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max

function readWindow(row: unknown): RateWindow {
  const w = row as RateWindow
  if (!w || typeof w !== 'object' || Array.isArray(w)) throw Error('Invalid rate period')
  const keys = Object.keys(w).sort().join()
  if (keys !== 'column,from,until' || !isDay(w.from) || !isDay(w.until) || w.from >= w.until ||
    typeof w.column !== 'string' || !(RATE_COLUMNS as readonly string[]).includes(w.column))
    throw Error('Invalid rate period')
  return {from: w.from, until: w.until, column: w.column}
}

/** Strict reader used by the server before quoting and by the admin before saving. Throws on any doubt. */
export function readLayantaraTerms(value: unknown): LayantaraTerms {
  const v = value as LayantaraTerms
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Missing Layantara terms')
  if (!text(v.supplier, 120) || !text(v.source, 300) || !isDay(v.verifiedAt)) throw Error('Missing supplier, source or verification date')
  if (!Number.isInteger(v.markupPercent) || v.markupPercent < 0 || v.markupPercent > 300) throw Error('Invalid markup')
  let ratePeriods: RateWindow[] | null = null
  if (v.ratePeriods !== null) {
    if (!Array.isArray(v.ratePeriods) || v.ratePeriods.length < 1 || v.ratePeriods.length > 60) throw Error('Invalid rate periods')
    ratePeriods = v.ratePeriods.map(readWindow).sort((a, b) => a.from.localeCompare(b.from))
    if (ratePeriods.some((w, i) => i > 0 && ratePeriods![i - 1].until > w.from)) throw Error('Overlapping rate periods')
  }
  return {supplier: v.supplier.trim(), source: v.source.trim(), verifiedAt: v.verifiedAt, markupPercent: v.markupPercent, ratePeriods}
}

/** Guest price for one night's partner net in satang, in satang. Null markup means price on request. */
// Same result as the former Math.round(net × (100 + markup) / 100), now from the shared commercial engine.
export const guestNight = (markup: Markup, netSatang: number): number | null =>
  markup === null ? null : priceDeal({basis: 'net_plus', share: {percentBp: markup * 100}, rounding: 'half_up'}, netSatang).guestTotalMinor
