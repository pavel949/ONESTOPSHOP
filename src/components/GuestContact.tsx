import {useState} from 'react'
import {useLanguage} from '../i18n'
import {aboutHref} from '../domain/about'
import {channelName, guestChannels, guestContact, type GuestChannel, type GuestContactInput} from '../domain/guestRequest'
import {Chips, control} from './kit'

type Draft = {name: string; phone: string; channel: GuestChannel; website: string}
/** Contact of a visitor who sends a request without an account. */
export function useGuestContact() {
  const [draft, set] = useState<Draft>({name: '', phone: '', channel: 'whatsapp', website: ''})
  return {draft, set, value: guestContact(draft)}
}

export const replyText = (guest: GuestContactInput, t: (ru: string, en: string) => string) =>
  guest.channel === 'phone'
    ? t('Перезвоним на номер ', 'We will call you on ') + guest.phone
    : t('Ответим Вам: ', 'We will message you: ') + channelName[guest.channel] + ' ' + guest.phone

export function GuestContactFields({contact, id, busy, signIn}: {
  contact: ReturnType<typeof useGuestContact>; id: string; busy: boolean; signIn?: () => void
}) {
  const {t, locale} = useLanguage()
  const {draft, set} = contact
  const badPhone = draft.phone.trim().length > 6 && !guestContact({...draft, name: 'Guest', website: ''})
  return <fieldset data-guest-contact="" disabled={busy} className="space-y-3 rounded-card bg-mist p-3 text-sm">
    <legend className="sr-only">{t('Как с Вами связаться', 'How to reach you')}</legend>
    <p className="font-semibold">{t('Куда Вам ответить? Аккаунт не нужен.', 'Where should we reply? No account needed.')}</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label htmlFor={id + '-name'}>{t('Ваше имя', 'Your name')}
        <input id={id + '-name'} required minLength={2} maxLength={100} autoComplete="name" className={control}
          value={draft.name} onChange={e => set({...draft, name: e.target.value})}/>
      </label>
      <label htmlFor={id + '-phone'}>{t('Телефон с кодом страны', 'Phone with country code')}
        <input id={id + '-phone'} required type="tel" inputMode="tel" autoComplete="tel" maxLength={40} placeholder="+7 900 000-00-00" className={control}
          aria-invalid={badPhone} aria-describedby={badPhone ? id + '-hint' : undefined}
          value={draft.phone} onChange={e => set({...draft, phone: e.target.value})}/>
      </label>
    </div>
    {badPhone && <p id={id + '-hint'} role="alert" className="text-danger">{t('Начните номер с + и кода страны, например +7 или +66.', 'Start with + and the country code, for example +44 or +66.')}</p>}
    <Chips name={id + '-channel'} hidden label={t('Способ связи', 'Preferred channel')} value={[draft.channel]} onChange={channel => set({...draft, channel})}
      options={guestChannels.map(channel => [channel, channel === 'phone' ? t('Звонок', 'Phone call') : channelName[channel]] as const)}/>
    {/* Hidden from people and assistive technology; only scripts fill it. */}
    <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={draft.website} onChange={e => set({...draft, website: e.target.value})}/>
    <p className="text-xs text-muted">
      {t('Контакт нужен, чтобы ответить на эту заявку.', 'We use your contact to answer this request.')}{' '}
      <a className="text-brand underline" href={aboutHref('privacy', locale)} target="_blank" rel="noopener noreferrer">{t('Конфиденциальность', 'Privacy')}</a>
      {signIn && <>{' · '}<button type="button" className="min-h-11 text-brand underline" onClick={signIn}>{t('У меня есть аккаунт', 'I have an account')}</button></>}
    </p>
  </fieldset>
}
