import {guestPhone} from './guestRequest'

/** One saved record that says something about renting or buying. */
export type JourneyRecord = {
  source: 'bookings' | 'enquiries' | 'investmentInquiries' | 'deals'
  userId?: string; clientPhone?: string; at: number
  enquiryType?: string; checkInDate?: string; verticalKey?: string; status?: string; stage?: string
}

/** What a record proves. A question about dated accommodation is a stay, not a purchase. */
export function journeySide(r: JourneyRecord): 'stay' | 'buy' | undefined {
  if (r.source === 'investmentInquiries' || r.source === 'deals') return 'buy'
  if (r.source === 'bookings') return r.status !== 'cancelled' && (!r.verticalKey || r.verticalKey.endsWith('_rental')) ? 'stay' : undefined
  if (r.enquiryType === 'booking_inquiry' || r.enquiryType === 'rental_booking') return 'stay'
  if (r.enquiryType === 'property_question') return r.checkInDate ? 'stay' : 'buy'
  return r.enquiryType === 'purchase_inquiry' ? 'buy' : undefined
}

/** People, not browser visits: a stay and a purchase are months apart, so only the saved records can link them.
 * An account and a guest request are one person when the phone is the same. */
export function rentToBuy(records: JourneyRecord[], since: number) {
  const parent = new Map<string, string>()
  const root = (key: string): string => {
    let top = key
    while (parent.has(top)) top = parent.get(top)!
    return top
  }
  const rows = records.flatMap(record => {
    const phone = guestPhone(record.clientPhone)
    const keys = [...(record.userId ? ['user:' + record.userId] : []), ...(phone ? ['phone:' + phone] : [])]
    const side = journeySide(record)
    if (!keys.length || !side || !(record.at > 0)) return []
    const [a, b] = [root(keys[0]), root(keys[keys.length - 1])]
    if (a !== b) parent.set(a, b)
    return [{record, side, key: keys[0]}]
  })
  const people = new Map<string, {stay: number; buy: number; freshStay: boolean; freshBuy: boolean; bought: boolean}>()
  for (const {record, side, key} of rows) {
    const id = root(key)
    const person = people.get(id) ?? {stay: Infinity, buy: Infinity, freshStay: false, freshBuy: false, bought: false}
    people.set(id, person)
    person[side] = Math.min(person[side], record.at)
    if (record.at >= since) person[side === 'stay' ? 'freshStay' : 'freshBuy'] = true
    if (record.source === 'deals' && record.stage === 'closed') person.bought = true
  }
  const all = [...people.values()]
  const buyers = all.filter(p => p.freshBuy), fromStay = buyers.filter(p => p.stay <= p.buy)
  return {
    guests: all.filter(p => p.freshStay).length,
    buyers: buyers.length,
    fromStay: fromStay.length,
    closed: buyers.filter(p => p.bought).length,
    closedFromStay: fromStay.filter(p => p.bought).length,
  }
}

type Signal = {name: string; sessionId?: string; props?: Record<string, unknown>}
/** The bridge inside one visit: opened a stay, saw what can be bought there, asked about it. */
export function bridgeVisits(rows: Signal[], destination: string) {
  const seen = new Set<string>(), opened = new Set<string>()
  for (const {name, sessionId, props} of rows) {
    if (!sessionId || props?.destination !== destination) continue
    if (name === 'project_view' && props.kind === 'own_here') seen.add(sessionId)
    // Rows arrive in time order, so a tap counts only after the block was on screen.
    else if (name === 'contact_click' && props.kind === 'buy' && seen.has(sessionId)) opened.add(sessionId)
  }
  return {seen: seen.size, opened: opened.size}
}
