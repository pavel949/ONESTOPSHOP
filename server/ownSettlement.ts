import {FieldValue, type DocumentData, type Firestore} from 'firebase-admin/firestore'

const validId = (v: unknown): v is string => typeof v === 'string' && /^[\w-]{1,160}$/.test(v)
const cents = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : NaN

/**
 * True only when the order's listing still belongs to this account and to no partner.
 * A listing published on behalf of a supplier must be handed to that partner instead,
 * otherwise closing the order here would hide money the supplier is owed.
 */
export async function companyListing(db: Firestore, invoice: DocumentData, uid: string): Promise<boolean> {
  if (!validId(invoice.referenceId)) return false
  const service = invoice.billingType === 'service'
  const order = (await db.doc((service ? 'serviceTickets/' : 'bookings/') + invoice.referenceId).get()).data()
  const id = service ? order?.providerId : order?.stayId
  if (!order || (service ? order.providerOwnerId : order.stayOwnerId) !== uid || !validId(id)) return false
  const sources = service ? ['serviceProviders', 'catalogOfferings'] : ['properties', 'stays', 'charters', 'catalogOfferings']
  const found = (await db.getAll(...sources.map(name => db.doc(name + '/' + id)))).filter(d => d.exists)
  if (found.length !== 1 || found[0].get('ownerId') !== uid) return false
  const partner = found[0].get('partnerId')
  return !partner || (validId(partner) && (await db.doc('partnerAccounts/' + partner).get()).get('userId') === uid)
}

/** Closes a queued payout as company income. No money moves and the original split stays on the invoice. */
export async function retainPayout(db: Firestore, uid: string, invoiceId: string): Promise<boolean> {
  return db.runTransaction(async tx => {
    const [invoice, payout, release, kept] = await tx.getAll(db.doc('invoices/' + invoiceId), db.doc('payouts/' + invoiceId),
      db.doc('auditLog/release_' + invoiceId), db.doc('auditLog/retained_' + invoiceId))
    const i = invoice.data(), p = payout.data()
    if (!i || !p || i.payeeId !== uid || p.payeeId !== uid || i.userId === uid) return false
    if (p.status === 'retained') return kept.exists
    if (i.status !== 'paid' || p.status !== 'queued' || kept.exists || i.reviewRequired || i.payoutBlocked || i.refundStartedAt || i.stripeReviewId ||
      release.get('action') !== 'release' || cents(p.amountUsd) !== cents(i.providerPayout)) return false
    if (i.slotReservationId !== undefined) {
      const slot = validId(i.slotReservationId) ? await tx.get(db.doc('slotReservations/' + i.slotReservationId)) : undefined
      if (slot?.get('invoiceId') !== invoiceId || !['completed', 'resolved'].includes(slot.get('status'))) return false
    }
    const at = FieldValue.serverTimestamp()
    tx.update(payout.ref, {status: 'retained', retainedAt: at, retainedBy: uid})
    tx.update(invoice.ref, {payoutRetainedAt: at, updatedAt: at})
    tx.create(kept.ref, {action: 'payout_retained', invoiceId, payeeId: uid, amountUsd: p.amountUsd, by: uid, at})
    return true
  })
}
