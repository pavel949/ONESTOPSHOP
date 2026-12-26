import {createContext, useEffect, useRef, useState} from 'react'
import {useLanguage} from '../i18n'
import {attribution} from '../domain/attribution'
import {track} from '../utils/analytics'
import type {CustomerEnquiry} from '../types'
import {guestContact, type GuestChannel} from '../domain/guestRequest'
import {GuestContactFields, replyText, useGuestContact} from './GuestContact'

/** True where the app can take a request from a visitor without an account. */
export const GuestRequests = createContext(false)

export class GuestCancelled extends Error {
  constructor() { super('Request not sent') }
}
export const guestCancelled = (error: unknown): boolean => error instanceof GuestCancelled

export type GuestEnquiry = Pick<CustomerEnquiry, 'destinationId' | 'enquiryType' | 'subjectTitle' | 'message'> &
  Partial<Pick<CustomerEnquiry, 'propertyId' | 'propertyCode' | 'unitName' | 'serviceId' | 'situationCategory' | 'urgency' |
    'checkInDate' | 'checkOutDate' | 'guests' | 'buyerBrief' | 'experienceParty'>>
type Known = {name?: string; phone?: string; email?: string; channel?: GuestChannel}
type Pending = Known & {enquiry: GuestEnquiry; resolve: () => void; reject: (error: Error) => void}
let push: ((pending: Pending) => void) | null = null

/** Sends the request and resolves once the server has saved it. Asks for a name and a phone only when the form has not
 * collected them already: nobody should type the same contact twice. */
export function sendAsGuest(enquiry: GuestEnquiry, known: Known = {}): Promise<void> {
  return new Promise((resolve, reject) => push ? push({enquiry, ...known, resolve, reject}) : reject(new GuestCancelled()))
}

export function GuestRequestHost({signIn}: {signIn: () => void}) {
  const {t} = useLanguage()
  const contact = useGuestContact()
  const [current, show] = useState<Pending | null>(null)
  const [busy, lock] = useState(false)
  const [problem, warn] = useState('')
  const [reference, confirm] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const attempt = useRef({body: '', id: ''})
  const ready = useRef(false)
  useEffect(() => {
    push = pending => {
      const given = {name: pending.name || '', phone: pending.phone || '', channel: pending.channel || 'whatsapp', website: ''} as const
      ready.current = !!guestContact(given)
      contact.set(draft => ready.current ? given : {...draft, name: pending.name || draft.name, phone: pending.phone || draft.phone})
      warn(''); confirm(''); show(pending)
    }
    return () => { push = null }
  }, [])
  useEffect(() => {
    if (!current) return
    if (!dialog.current?.open) dialog.current?.showModal()
    if (ready.current) { ready.current = false; void submit() }
  }, [current])
  const finish = (sent: boolean) => {
    if (!current || busy) return
    if (sent) current.resolve(); else current.reject(new GuestCancelled())
    dialog.current?.close()
    show(null)
  }
  async function submit() {
    if (!current || busy) return
    if (!contact.value) return warn(t('Укажите имя и телефон с кодом страны.', 'Add your name and a phone number with the country code.'))
    lock(true); warn('')
    try {
      const body = JSON.stringify({...attribution(), guest: contact.draft, email: current.email || '', enquiry: current.enquiry})
      // Identical details keep one id, so a retry after a lost answer cannot create a second request.
      if (attempt.current.body !== body) attempt.current = {body, id: crypto.randomUUID()}
      const response = await fetch('/api/guest/enquiry', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({...JSON.parse(body), requestId: attempt.current.id}), signal: AbortSignal.timeout(20000)})
      if (response.ok) {
        track('enquiry_submit', {kind: current.enquiry.enquiryType, destination: current.enquiry.destinationId})
        confirm(String((await response.json()).reference))
      }
      else warn(response.status === 429 ? t('Слишком много заявок подряд. Напишите нам в WhatsApp.', 'Too many requests in a row. Please message us on WhatsApp.')
        : response.status === 409 ? t('Предложение изменилось или снято. Обновите страницу.', 'This offer has changed or is no longer available. Refresh the page.')
        : t('Не удалось сохранить запрос. Повторите попытку.', 'Could not save the request. Please try again.'))
    } catch { warn(t('Не удалось сохранить запрос. Повторите попытку.', 'Could not save the request. Please try again.')) }
    finally { lock(false) }
  }
  return <dialog ref={dialog} data-guest-request="" aria-label={t('Отправка заявки', 'Send a request')}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card bg-white p-4 text-ink shadow-xl backdrop:bg-ink/55"
    onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}
    onCancel={event => { event.preventDefault(); finish(!!reference) }}>
    {current && (reference ? <div className="space-y-3 text-sm" role="status">
      <p className="text-lg font-semibold">{t('Заявка принята', 'Request received')} · {reference}</p>
      <p className="break-words">{current.enquiry.subjectTitle}</p>
      <p className="font-semibold">{contact.value && replyText(contact.value, t)}</p>
      <p>{current.enquiry.enquiryType === 'life_situation'
        ? t('Команда прочитает запрос и ответит. Если есть угроза жизни или здоровью, сразу звоните в экстренные службы.', 'Our team will read this and reply. If life or health is at risk, call the emergency services now.')
        : t('Это ещё не бронь: команда проверит условия и напишет вам.', 'This is not a booking yet: our team will check the details and write to you.')}</p>
      <button type="button" autoFocus className="min-h-12 w-full rounded-ctl bg-brand font-semibold text-white" onClick={() => finish(true)}>{t('Готово', 'Done')}</button>
    </div> : <form className="space-y-3 text-sm" onSubmit={event => { event.preventDefault(); void submit() }}>
      <p className="break-words font-semibold">{current.enquiry.subjectTitle}</p>
      <GuestContactFields contact={contact} id="guest-request" busy={busy} signIn={() => { finish(false); signIn() }}/>
      {problem && <p role="alert" className="text-danger">{problem}</p>}
      <button type="submit" disabled={busy} className="min-h-12 w-full rounded-ctl bg-brand font-semibold text-white disabled:opacity-60">{busy ? t('Отправляем…', 'Sending…') : t('Отправить заявку', 'Send request')}</button>
      <button type="button" disabled={busy} className="min-h-11 w-full text-brand" onClick={() => finish(false)}>{t('Отмена', 'Cancel')}</button>
    </form>)}
  </dialog>
}
