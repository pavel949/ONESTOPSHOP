import {routes} from './airportTransfer'
import {priceDeal} from './commercialTerms'

// Commercial terms for Phuket airport transfers. They are operator data, edited by staff in the
// admin and stored in commercialTerms/{TRANSFER_TERMS_ID}, which only staff and the server can read.
// Code holds the validation and the formula; every price, the markup and the supplier live in data.
export const TRANSFER_TERMS_ID = 'transfers_phuket'

export type ClassNet = {sedan: number | null; van: number | null}
export type TransferTariff = {
  from: string; through: string; zone: number; van: boolean
  net: number | null; nightNet: number | null; maxBags: number | null
}
export type TransferTerms = {
  supplier: string
  source: string
  /** Date the operator last confirmed these nets with the supplier (YYYY-MM-DD). */
  verifiedAt: string
  /** Platform markup on the supplier net, in whole percent. Guest price = ceil(net × (100 + markup) / 100). */
  markupPercent: number
  /** One row per transfer zone, in the order of `routes`. Null means price on request. */
  zones: ClassNet[]
  /** Night return to the airport (22:00–06:00). Null means price on request. */
  nightNet: ClassNet
  /** Net per child seat. Null means seats are on request and a quote with seats shows no price. */
  childSeatNet: {min: number; max: number} | null
  /** Optional dated register. When present it replaces the zone table in full. */
  tariffs: TransferTariff[]
}

const isDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false
  const d = new Date(value)
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
}
const MAX_FARE = 1_000_000
const fare = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= MAX_FARE
const optionalFare = (v: unknown): v is number | null => v === null || fare(v)
const text = (v: unknown, max: number) => typeof v === 'string' && v.trim().length > 0 && v.length <= max
const classNet = (v: unknown): v is ClassNet => !!v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).sort().join() === 'sedan,van'
  && optionalFare((v as ClassNet).sedan) && optionalFare((v as ClassNet).van)

function readTariff(row: unknown): TransferTariff {
  const r = row as TransferTariff
  if (!r || typeof r !== 'object' || !isDay(r.from) || !isDay(r.through) || r.from > r.through ||
    !Number.isInteger(r.zone) || !routes[r.zone] || typeof r.van !== 'boolean' ||
    !optionalFare(r.net) || !optionalFare(r.nightNet) ||
    !(r.maxBags === null || Number.isSafeInteger(r.maxBags) && r.maxBags >= 0)) throw Error('Invalid transfer tariff')
  return {from: r.from, through: r.through, zone: r.zone, van: r.van, net: r.net, nightNet: r.nightNet, maxBags: r.maxBags}
}

/** Strict reader used by the server before quoting and by the admin before saving. Throws on any doubt. */
export function readTransferTerms(value: unknown): TransferTerms {
  const v = value as TransferTerms
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Missing transfer terms')
  if (!text(v.supplier, 120) || !text(v.source, 300) || !isDay(v.verifiedAt)) throw Error('Missing supplier, source or verification date')
  if (!Number.isInteger(v.markupPercent) || v.markupPercent < 0 || v.markupPercent > 300) throw Error('Invalid markup')
  if (!Array.isArray(v.zones) || v.zones.length !== routes.length || !v.zones.every(classNet)) throw Error('Invalid zone table')
  if (!classNet(v.nightNet)) throw Error('Invalid night rate')
  const seat = v.childSeatNet
  if (!(seat === null || seat && fare(seat.min) && fare(seat.max) && seat.min <= seat.max)) throw Error('Invalid child seat rate')
  if (!Array.isArray(v.tariffs) || v.tariffs.length > 500) throw Error('Invalid tariffs')
  const tariffs = v.tariffs.map(readTariff)
  const groups = new Map<string, TransferTariff[]>()
  for (const row of tariffs) {
    const key = row.zone + ':' + row.van
    const group = groups.get(key) ?? []
    if (group.some(o => o.from <= row.through && o.through >= row.from)) throw Error('Overlapping transfer tariffs')
    group.push(row)
    groups.set(key, group)
  }
  return {
    supplier: v.supplier.trim(), source: v.source.trim(), verifiedAt: v.verifiedAt, markupPercent: v.markupPercent,
    zones: v.zones.map(z => ({sedan: z.sedan, van: z.van})), nightNet: {sedan: v.nightNet.sedan, van: v.nightNet.van},
    childSeatNet: seat ? {min: seat.min, max: seat.max} : null, tariffs,
  }
}

/** Guest price for one net amount. Whole baht, rounded up, from the shared commercial engine. */
export const guestFare = (terms: Pick<TransferTerms, 'markupPercent'>, net: number) =>
  priceDeal({basis: 'net_plus', share: {percentBp: terms.markupPercent * 100}}, net).guestTotalMinor
