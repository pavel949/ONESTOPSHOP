import { useContext, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { BookingRecord, EnquiryType, SituationUrgency, UnifiedUserProfile } from '../types';
import type { PhuketService } from '../data/phuketServices';
import { destinationDay } from '../domain/destinationClock';
import { marketLabel } from '../domain/marketCopy';
import type { Situation } from '../domain/situations';
import { useLanguage } from '../i18n';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { GuestRequests, guestCancelled } from './GuestRequest';
import { BookingDate, RequestReceipt } from './RequestFields';
import { RequestSignInNote, useRequestSignIn } from './RequestSignIn';
import { TeamContact } from './TeamContact';

export type LifeEnquiry = {
  onCreated?: (id: string) => void;
  enquiryType: EnquiryType;
  subjectTitle: string;
  situationCategory?: string;
  urgency?: SituationUrgency;
  relatedBookingId?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  checkInDate?: string;
  message: string;
};
const field = 'mt-1 block w-full min-h-11 rounded-ctl border border-line bg-white px-3 py-2.5 text-base text-ink focus:border-brand';

/** One question to the team. The situation is already in the request, so nobody retells it. */
export function LifeRequest({ situation, services, destinationId, destinationName, isAuthenticated, profile, bookings, onRequireAuth, onCreateEnquiry, close }: {
  situation?: Situation;
  services: PhuketService[];
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  profile: UnifiedUserProfile | null;
  bookings: BookingRecord[];
  onRequireAuth: () => void;
  onCreateEnquiry: (enquiry: LifeEnquiry) => Promise<void>;
  close: () => void;
}) {
  const { t, locale } = useLanguage();
  const signIn = useRequestSignIn(true, isAuthenticated, onRequireAuth, 'situations', destinationId);
  const ready = useContext(GuestRequests) || isAuthenticated;
  const known = signIn.acceptsProfile(profile?.userId) ? profile : null;
  const today = destinationDay(destinationId);
  const [name, setName] = useState(known?.name || '');
  const [email, setEmail] = useState(known?.email || '');
  const [phone, setPhone] = useState(known?.phone || '');
  const [date, setDate] = useState(today);
  const [details, setDetails] = useState('');
  const [service, setService] = useState('');
  const [booking, setBooking] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [error, setError] = useState('');
  // Entry and visa questions must not collect travel history or passport data.
  const contactOnly = situation?.id === 'entry';
  const title = situation ? t(situation.ru, situation.en) : t('Другой вопрос', 'Other question');
  const contact = t(`Нужна помощь. Место — ${destinationName}.`, `I need help in ${destinationName}.`);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  useEffect(() => {
    if (!known) return;
    setName((v) => v || known.name || '');
    setEmail((v) => v || known.email || '');
    setPhone((v) => v || known.phone || '');
  }, [known]);
  const owner = useRef(signIn.generation);
  useLayoutEffect(() => {
    // Another account must not see the previous person's draft.
    if (owner.current !== signIn.generation) close();
    owner.current = signIn.generation;
  }, [signIn.generation]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (!contactOnly && !details.trim()) return setError(t('Расскажите в 1–2 предложениях, что нужно решить.', 'Tell us in a sentence or two what you need.'));
    if (!ready) return void signIn.signIn();
    setBusy(true);
    try {
      const wanted = services.find((s) => s.leaf === service);
      await onCreateEnquiry({
        onCreated: (id) => { if (signIn.isCurrent()) setReceipt(id); },
        enquiryType: 'life_situation',
        subjectTitle: `[${marketLabel(t, 'situations')}] ${title}`,
        ...(situation ? { situationCategory: 'life_' + situation.chapter } : {}),
        urgency: 'planned',
        ...(bookings.some((b) => b.id === booking) ? { relatedBookingId: booking } : {}),
        clientName: name.trim() || known?.name || 'Guest',
        clientEmail: email.trim() || known?.email || '',
        clientPhone: phone.trim() || known?.phone || '',
        ...(date ? { checkInDate: date } : {}),
        message: [wanted ? t('Нужна услуга', 'Service needed') + ': ' + t(wanted.ru, wanted.en) : '', contactOnly ? title : details.trim()].filter(Boolean).join('\n'),
      });
      if (signIn.isCurrent()) setSent(true);
    } catch (err) {
      if (!signIn.isCurrent() || guestCancelled(err)) return;
      setError(t('Не удалось сохранить заявку. Попробуйте ещё раз или напишите нам в WhatsApp.', 'We could not save the request. Try again or message us on WhatsApp.'));
    } finally {
      if (signIn.isCurrent()) setBusy(false);
    }
  }

  const row = (label: string, id: string, control: ReactNode) => <div><label htmlFor={id} className="text-sm font-semibold">{label}</label>{control}</div>;
  return (
    <section aria-label={t('Спросить команду', 'Ask our team')} className="mx-auto w-full max-w-xl space-y-4">
      <button type="button" disabled={busy} className="min-h-11 text-sm font-semibold text-ocean hover:underline" onClick={close}>← {situation ? title : t('Все ситуации', 'All situations')}</button>
      <h1 ref={heading} tabIndex={-1} className="text-page text-ink outline-none focus-visible:outline-none">{sent ? t('Заявка отправлена', 'Request sent') : t('Спросить команду', 'Ask our team')}</h1>
      {sent ? (
        <div className="space-y-4">
          <p>{t('Ответ придёт в «Мои заявки».', 'The reply will arrive in My requests.')}</p>
          <RequestReceipt destinationId={destinationId} id={receipt} />
          <TeamContact locale={locale} message={contact} />
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4 rounded-card border border-line bg-white p-4 sm:p-6">
          <RequestSignInNote authenticated={ready} review={signIn.review} />
          {situation && <p className="rounded-ctl bg-mist p-3 text-sm"><span className="text-muted">{t('Ситуация', 'Situation')}</span><strong className="block">{title}</strong></p>}
          {services.length > 0 && row(t('Нужна услуга (необязательно)', 'Service needed (optional)'), 'situationService',
            <select id="situationService" className={field} value={service} onChange={(e) => setService(e.target.value)}>
              <option value="">{t('Пока не знаю', 'Not sure yet')}</option>
              {services.map((s) => <option key={s.leaf} value={s.leaf}>{t(s.ru, s.en)}</option>)}
            </select>)}
          {contactOnly
            ? <p className="text-sm">{t('Для связи достаточно Ваших контактов. Не указывайте паспортные данные и историю поездок.', 'Your contact details are enough. Do not share passport details or travel history.')}</p>
            : <div>
                {row(t('Что нужно решить', 'What do you need'), 'situationDetails',
                  <textarea id="situationDetails" required rows={4} maxLength={1000} className={field} value={details} aria-describedby="situationNote"
                    placeholder={t('Район, срок и что уже сделали', 'Area, timing and what you have already done')} onChange={(e) => setDetails(e.target.value)} />)}
                <p id="situationNote" className="mt-1 text-xs text-muted">{t('Не присылайте номера паспортов и медицинские документы.', 'Do not send passport numbers or medical records.')}</p>
              </div>}
          {row(t('Когда нужна помощь', 'Target date'), 'situationDate',
            <BookingDate id="situationDate" min={today} value={date} onChange={(e) => setDate(e.target.value)} />)}
          {bookings.length > 0 && !contactOnly && row(t('Бронирование жилья (необязательно)', 'Your stay booking (optional)'), 'situationBooking',
            <select id="situationBooking" className={field} value={booking} onChange={(e) => setBooking(e.target.value)}>
              <option value="">{t('Без бронирования', 'Standalone request')}</option>
              {bookings.map((b) => <option key={b.id} value={b.id}>{b.stayTitle} ({b.checkInDate})</option>)}
            </select>)}
          {row(t('Ваше имя', 'Your name'), 'situationName',
            <input id="situationName" autoComplete="name" required={isAuthenticated} maxLength={120} className={field} value={name} onChange={(e) => setName(e.target.value)} />)}
          <div className="grid gap-4 sm:grid-cols-2">
            {row(t('Телефон или WhatsApp', 'Phone or WhatsApp'), 'situationPhone',
              <input id="situationPhone" type="tel" autoComplete="tel" maxLength={40} placeholder="+66" className={field} value={phone} onChange={(e) => setPhone(e.target.value)} />)}
            {row(t('Электронная почта', 'Email'), 'situationEmail',
              <input id="situationEmail" type="email" autoComplete="email" maxLength={160} required={isAuthenticated} className={field} value={email} onChange={(e) => setEmail(e.target.value)} />)}
          </div>
          {error && <p role="alert" className="text-sm text-danger">{error} <a className="underline" href={buildAdminWhatsAppUrl(contact)} rel="noopener noreferrer" target="_blank">WhatsApp</a></p>}
          <button type="submit" disabled={busy || signIn.busy} className="min-h-12 w-full rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover disabled:opacity-60">
            {signIn.busy ? t('Входим…', 'Signing in…') : busy ? t('Отправляем…', 'Sending…') : ready ? t('Отправить заявку', 'Send request') : t('Войти и продолжить', 'Sign in to continue')}
          </button>
        </form>
      )}
    </section>
  );
}
