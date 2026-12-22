// A request from a visitor without an account. The phone is the identity the team answers to,
// so it is required; the channel only says where to write first.
export const guestChannels = ['whatsapp', 'telegram', 'phone'] as const
export type GuestChannel = typeof guestChannels[number]
export type GuestContactInput = {name: string; phone: string; channel: GuestChannel}

export const channelName: Record<GuestChannel, string> = {whatsapp: 'WhatsApp', telegram: 'Telegram', phone: 'Телефон / Phone'}

/** International form with a plus, or '' when the number cannot be called back. */
export function guestPhone(value: unknown): string {
  if (typeof value !== 'string' || value.length > 40 || /[^\d\s()+.-]/.test(value)) return ''
  const plus = value.trim().startsWith('+')
  let digits = value.replace(/\D/g, '')
  if (!plus && digits.startsWith('00')) digits = digits.slice(2)
  else if (!plus && /^8\d{10}$/.test(digits)) digits = '7' + digits.slice(1) // Russian domestic form
  else if (!plus && /^0\d{9}$/.test(digits)) digits = '66' + digits.slice(1) // Thai mobile form
  else if (!plus && digits.length < 11) return '' // no country code: we would guess wrong
  return /^[1-9]\d{7,14}$/.test(digits) ? '+' + digits : ''
}

export function guestContact(value: unknown): GuestContactInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const {name, phone, channel, website} = value as Record<string, unknown>
  if (website) return null // hidden field: only scripts fill it
  const cleanName = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim() : ''
  const number = guestPhone(phone)
  if (cleanName.length < 2 || cleanName.length > 100 || !number) return null
  if (!guestChannels.includes(channel as GuestChannel)) return null
  return {name: cleanName, phone: number, channel: channel as GuestChannel}
}

/** Firebase never issues ids with an underscore, so a guest id cannot belong to an account. */
export const isGuestUid = (uid: unknown): uid is string => typeof uid === 'string' && /^guest_[a-f0-9]{32}$/.test(uid)
