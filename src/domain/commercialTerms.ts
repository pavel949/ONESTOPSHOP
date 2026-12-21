// One calculation for every supplier deal. Terms are operator data (versioned, edited in the admin);
// this file holds only the rules. All money is integer minor units (satang, cents): no floats,
// no math in the UI. Our revenue is the markup or the commission, never the guest's gross.

/** How our share is taken. Exactly one per terms version, so markup and commission never stack. */
export type Basis =
  /** Supplier gives a net price; we add our share on top. Also our own services (net = our cost). */
  | 'net_plus'
  /** Supplier sets the guest price; our share is included in it (commission, referral fee). */
  | 'gross_minus'
  /** Only the net is known; the guest price is grossed up so our percent is included in it: net / (1 − c). */
  | 'net_grossup'

/** Our share: a percent in basis points (2000 = 20%) or a fixed amount per operation or per unit. */
export type Share = {percentBp: number} | {fixedMinor: number; per: 'operation' | 'unit'}

export type PriceModel = {
  basis: Basis
  share: Share
  /** Net-plus percent only: how a fractional unit is settled. Defaults to 'up' (never below the share). */
  rounding?: 'up' | 'half_up'
  /** Net-plus only: round the guest price up to this step (100 = whole baht). Defaults to 1. */
  roundUpTo?: number
}

/** An extra the guest pays. A supplier extra follows the model; a platform fee is all ours. */
export type Fee = {code: string; amountMinor: number; per: 'operation' | 'unit'; to: 'supplier' | 'platform'}

export type CommercialTerms = {
  id: string
  version: number
  /** Agreement the terms belong to (supplier) and optional narrower scope. Most specific wins. */
  supplierId: string
  offerId?: string
  currency: string
  /** Inclusive service-date window. effectiveTo null = open-ended. YYYY-MM-DD. */
  effectiveFrom: string
  effectiveTo: string | null
  model: PriceModel
  fees: Fee[]
  /** Who takes the guest's money. Decides whether we owe the supplier or the supplier owes us. */
  collectedBy: 'platform' | 'supplier'
  /** Days after the service date when the payable or receivable is due. */
  settlementDays: number
  /**
   * Our role in the sale. 'agent' (default): the supplier sells to the guest and our revenue is the
   * share only; money we collect is held for the supplier. 'principal' is reserved, not used yet,
   * until the accountant confirms the treatment.
   */
  role: 'agent' | 'principal'
}

export type Quote = {
  currency: string
  guestTotalMinor: number
  supplierPayableMinor: number
  platformRevenueMinor: number
  /** Money we owe the supplier (we collected) or the supplier owes us (they collected). One is zero. */
  payableToSupplierMinor: number
  receivableFromSupplierMinor: number
  collectedBy: CommercialTerms['collectedBy']
  role: CommercialTerms['role']
}

/** Frozen at confirmation. Later term changes never rewrite it. */
export type DealSnapshot = Quote & {termsId: string; termsVersion: number; serviceDate: string; quantity: number; amountMinor: number; frozenAt: string}

const minor = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const day = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) return false
  const d = new Date(v)
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v
}
const id = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v)

export function readPriceModel(value: unknown): PriceModel {
  const m = value as PriceModel
  if (!m || typeof m !== 'object' || !['net_plus', 'gross_minus', 'net_grossup'].includes(m.basis)) throw Error('Invalid price basis')
  const s = m.share as Record<string, unknown>
  let share: Share
  if (s && Object.keys(s).join() === 'percentBp' && Number.isSafeInteger(s.percentBp) && (s.percentBp as number) >= 0) {
    // A commission above 100% would leave the supplier with a negative payable.
    if (m.basis === 'gross_minus' && (s.percentBp as number) > 10000) throw Error('Commission above 100%')
    // Grossing up by 100% or more has no finite guest price.
    if (m.basis === 'net_grossup' && (s.percentBp as number) >= 10000) throw Error('Included commission must be below 100%')
    if ((s.percentBp as number) > 100000) throw Error('Markup above 1000%')
    share = {percentBp: s.percentBp as number}
  } else if (s && Object.keys(s).sort().join() === 'fixedMinor,per' && minor(s.fixedMinor) && (s.per === 'operation' || s.per === 'unit')) {
    share = {fixedMinor: s.fixedMinor, per: s.per}
  } else throw Error('Invalid share')
  if (m.basis === 'net_grossup' && !('percentBp' in share)) throw Error('Gross-up takes a percent')
  if (m.roundUpTo !== undefined && !(Number.isSafeInteger(m.roundUpTo) && m.roundUpTo >= 1 && m.roundUpTo <= 100000)) throw Error('Invalid rounding')
  if (m.roundUpTo !== undefined && m.basis === 'gross_minus') throw Error('Rounding does not apply to a supplier-set price')
  if (m.rounding !== undefined && (m.rounding !== 'up' && m.rounding !== 'half_up' || m.basis !== 'net_plus' || !('percentBp' in share))) throw Error('Invalid rounding mode')
  return {basis: m.basis, share, ...(m.rounding !== undefined ? {rounding: m.rounding} : {}), ...(m.roundUpTo !== undefined ? {roundUpTo: m.roundUpTo} : {})}
}

/** Strict reader for stored terms. Throws on any doubt; callers quote "on request" instead. */
export function readCommercialTerms(value: unknown): CommercialTerms {
  const v = value as CommercialTerms
  if (!v || typeof v !== 'object') throw Error('Missing terms')
  if (!id(v.id) || !Number.isSafeInteger(v.version) || v.version < 1 || !id(v.supplierId) || (v.offerId !== undefined && !id(v.offerId))) throw Error('Invalid identity')
  if (typeof v.currency !== 'string' || !/^[A-Z]{3}$/.test(v.currency)) throw Error('Invalid currency')
  if (!day(v.effectiveFrom) || !(v.effectiveTo === null || day(v.effectiveTo) && v.effectiveTo >= v.effectiveFrom)) throw Error('Invalid dates')
  if (!Array.isArray(v.fees) || v.fees.length > 20) throw Error('Invalid fees')
  const fees = v.fees.map(f => {
    if (!f || !id(f.code) || !minor(f.amountMinor) || (f.per !== 'operation' && f.per !== 'unit') || (f.to !== 'supplier' && f.to !== 'platform')) throw Error('Invalid fee')
    return {code: f.code, amountMinor: f.amountMinor, per: f.per, to: f.to}
  })
  if (v.collectedBy !== 'platform' && v.collectedBy !== 'supplier') throw Error('Invalid collector')
  if (!Number.isSafeInteger(v.settlementDays) || v.settlementDays < 0 || v.settlementDays > 365) throw Error('Invalid settlement days')
  const role = (v as {role?: unknown}).role ?? 'agent'
  if (role !== 'agent' && role !== 'principal') throw Error('Invalid role')
  return {
    id: v.id, version: v.version, supplierId: v.supplierId, ...(v.offerId !== undefined ? {offerId: v.offerId} : {}),
    currency: v.currency, effectiveFrom: v.effectiveFrom, effectiveTo: v.effectiveTo,
    model: readPriceModel(v.model), fees, collectedBy: v.collectedBy, settlementDays: v.settlementDays, role,
  }
}

// Integer helpers. Percent shares use basis points; BigInt keeps large totals exact.
const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b
const halfUp = (a: bigint, b: bigint) => (a * 2n + b) / (2n * b)
const safe = (n: bigint) => {
  if (n < 0n || n > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Amount out of range')
  return Number(n)
}

/**
 * Price one line. `amountMinor` is the supplier's net (net_plus) or the supplier's guest price
 * (gross_minus) for one unit; `quantity` counts units (nights, seats, cars). Returns the full split.
 * Invariant checked on every call: guest total = supplier payable + platform revenue.
 */
export function priceDeal(model: PriceModel, amountMinor: number, quantity = 1, fees: Fee[] = []): Pick<Quote, 'guestTotalMinor' | 'supplierPayableMinor' | 'platformRevenueMinor'> {
  if (!minor(amountMinor) || !Number.isSafeInteger(quantity) || quantity < 1) throw Error('Invalid amount')
  const units = BigInt(quantity)
  const feeTotal = (to: Fee['to']) => fees.filter(f => f.to === to)
    .reduce((sum, f) => sum + BigInt(f.amountMinor) * (f.per === 'unit' ? units : 1n), 0n)
  // Supplier extras are part of the supplier amount and take the same share as the base price.
  const base = BigInt(amountMinor) * units + feeTotal('supplier')
  const platformFees = feeTotal('platform')
  const s = model.share
  const fixed = 'fixedMinor' in s ? BigInt(s.fixedMinor) * (s.per === 'unit' ? units : 1n) : 0n
  let supplier: bigint, share: bigint
  if (model.basis === 'net_plus') {
    supplier = base
    const raw = 'percentBp' in s ? (model.rounding === 'half_up' ? halfUp : ceilDiv)(base * BigInt(10000 + s.percentBp), 10000n) : base + fixed
    const step = BigInt(model.roundUpTo ?? 1)
    share = ceilDiv(raw, step) * step - base
  } else if (model.basis === 'net_grossup') {
    if (!('percentBp' in s) || s.percentBp >= 10000) throw Error('Invalid gross-up')
    supplier = base
    // Smallest whole guest price whose included share is at least the percent: ceil(net × 10000 / (10000 − bp)).
    const step = BigInt(model.roundUpTo ?? 1)
    share = ceilDiv(ceilDiv(base * 10000n, BigInt(10000 - s.percentBp)), step) * step - base
  } else {
    share = 'percentBp' in s ? halfUp(base * BigInt(s.percentBp), 10000n) : fixed
    if (share > base) throw Error('Share exceeds the supplier price')
    supplier = base - share
  }
  const guest = supplier + share + platformFees
  const result = {guestTotalMinor: safe(guest), supplierPayableMinor: safe(supplier), platformRevenueMinor: safe(share + platformFees)}
  if (result.guestTotalMinor !== result.supplierPayableMinor + result.platformRevenueMinor) throw Error('Split does not add up')
  return result
}

/** Full quote under stored terms, including who owes whom. */
export function quoteDeal(terms: CommercialTerms, amountMinor: number, quantity = 1): Quote {
  const p = priceDeal(terms.model, amountMinor, quantity, terms.fees)
  const weCollect = terms.collectedBy === 'platform'
  return {
    ...p, currency: terms.currency, collectedBy: terms.collectedBy, role: terms.role,
    payableToSupplierMinor: weCollect ? p.supplierPayableMinor : 0,
    receivableFromSupplierMinor: weCollect ? 0 : p.platformRevenueMinor,
  }
}

/**
 * Pick the terms that apply: the offer's own terms over the supplier agreement, and the version
 * whose window contains the service date. Overlapping versions at one scope are a data error.
 */
export function resolveTerms(all: CommercialTerms[], supplierId: string, offerId: string | undefined, serviceDate: string): CommercialTerms | undefined {
  if (!day(serviceDate)) return
  const live = all.filter(t => t.supplierId === supplierId && t.effectiveFrom <= serviceDate && (t.effectiveTo === null || serviceDate <= t.effectiveTo))
  for (const scope of [live.filter(t => offerId !== undefined && t.offerId === offerId), live.filter(t => t.offerId === undefined)]) {
    if (scope.length > 1) throw Error('Overlapping terms versions')
    if (scope.length === 1) return scope[0]
  }
}

/** Freeze the split at confirmation. Store the result as is; never recompute it from newer terms. */
export function freezeDeal(terms: CommercialTerms, amountMinor: number, quantity: number, serviceDate: string, now = new Date()): DealSnapshot {
  return {...quoteDeal(terms, amountMinor, quantity), termsId: terms.id, termsVersion: terms.version, serviceDate, quantity, amountMinor, frozenAt: now.toISOString()}
}
