import {GuestRequests, guestCancelled} from './GuestRequest';
import {GuestContactFields, replyText, useGuestContact} from './GuestContact';
import {RequestSignInNote, useRequestSignIn} from './RequestSignIn';
import {RequestReview,ScheduleDraft} from './RequestReview'
import {forgetSchedule} from '../domain/requestDraft'
import {RequestFields,describe,BookingDate,type Kind,type Answers} from './RequestFields'
import {destinationDay} from '../domain/destinationClock'
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { MARKET_CTA_CLASS } from './UnifiedMarketCard';
import React, { useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, MessageCircle, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import type { EnquiryType } from '../types';
import type { GuestChannel } from '../domain/guestRequest';

type Request = {
  onCreated?: (id:string)=>void;
  serviceId?:string; checkInDate?:string; checkOutDate?:string; guests?:number; targetOwnerId?:string; partnerId?:string;
  clientName?: string; clientPhone?: string; guestChannel?: GuestChannel;
  enquiryType: EnquiryType;
  subjectTitle: string;
  message: string;
  situationCategory?: string;
};
// Search supplies a total only. An explicit breakdown replaces it without assuming ages.
export function requestedParty(initial:number|undefined,answers:Answers){
 if(!answers.adults&&!answers.children)return !initial?undefined:Number.isInteger(initial)&&initial>0&&initial<=100?initial:null
 const adults=Number(answers.adults),children=Number(answers.children||0)
 return Number.isInteger(adults)&&adults>0&&Number.isInteger(children)&&children>=0&&adults+children<=100?adults+children:null
}
type AssistanceProps = {
  key?: string;
  serviceId?:string; owner?:string; partner?:string;
  /** Several things in one request: asks for a date and party size, the note is optional. */
  plan?:boolean;
  specific?:boolean; initialGuests?:number; kind?:Kind; initialDate?:string; departureDate?:string;
  destinationId: string;
  topic: string;
  criteria: string[];
  type: EnquiryType;
  authenticated: boolean;
  login: () => void;
  send?: (request: Request) => Promise<void>;
};
export function SearchAssistance(props: AssistanceProps) {
  const [expanded, expand] = useState(false);
  const lane = props.type === 'purchase_inquiry' ? 'investments'
    : props.type === 'experience_enquiry' ? 'experiences'
    : props.type === 'booking_inquiry' ? 'stays' : 'concierge';
  const signIn = useRequestSignIn(expanded, props.authenticated, props.login, lane, props.destinationId);
  const scope = JSON.stringify([signIn.generation, props.destinationId, props.type, props.serviceId, props.kind]);
  return <AssistanceForm {...props} key={scope} signIn={signIn} expanded={expanded} expand={expand}/>;
}

function ModalShell({
  title,
  busy,
  onClose,
  children,
}: {
  title: string;
  busy: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (!el.open) el.showModal();
    return () => {
      if (el.open) el.close();
    };
  }, []);
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') e.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !busy) onClose();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto overscroll-contain bg-cream p-0 text-ink backdrop:bg-ink/55 sm:m-auto sm:h-auto sm:max-h-[90dvh] sm:w-full sm:max-w-lg sm:rounded-sheet"
    >
      <div className="sticky top-0 z-10 flex min-h-14 items-center justify-between gap-3 border-b border-line bg-cream pl-4 pr-2 sm:pl-6">
        <h2 id={titleId} className="min-w-0 truncate text-base font-semibold text-ink">
          {title}
        </h2>
        <button
          type="button"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-ctl hover:bg-mist disabled:opacity-50"
          aria-label={t('Закрыть', 'Close')}
          disabled={busy}
          onClick={onClose}
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="space-y-4 p-4 sm:p-6 text-sm text-left text-ink [&_input]:text-base [&_select]:text-base [&_textarea]:text-base">
        {children}
      </div>
    </dialog>
  );
}

function AssistanceForm({
  plan,specific,kind,initialGuests,initialDate,departureDate,serviceId,owner,partner,
  destinationId,
  topic,
  criteria,
  type,
  authenticated,
  signIn, expanded, expand,
  send,
}: AssistanceProps & {
  signIn: ReturnType<typeof useRequestSignIn>;
  expanded: boolean;
  expand: (next: boolean) => void;
}) {
  const { t, locale } = useLanguage();
  const guestRequests = useContext(GuestRequests);
  const ready = guestRequests || authenticated;
  const guestContact = useGuestContact();
  const contactId = useId();
  const [state, set] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, edit] = useState('');
  const [guestWarn, setGuestWarn] = useState('');
  const [thread, setThread] = useState('');
  const lock = useRef(false);
  const [answers,change]=useState<Answers>({})
  const [chosen,pick]=useState('')
  const [size,resize]=useState(initialGuests?String(initialGuests):'')
  const free=!!kind||!!plan
  const draftKey=JSON.stringify([destinationId,kind,serviceId])
  const date=chosen||initialDate||''
  const today=destinationDay(destinationId)
  const guests=requestedParty(plan?Number(size)||undefined:initialGuests,answers)
  const partyLabel=guests&&(plan||initialGuests)?t('Гостей','Guests')+' · '+guests:''
  const useModal = Boolean(specific && !plan);
  const collectGuestInline = useModal && !authenticated && guestRequests;

  useEffect(() => {
    setGuestWarn('');
  }, [guestContact.draft]);

  if (!send) return null;
  const dates = departureDate ? [date,departureDate].join(' — ') : date;
  const context = [criteria.filter(Boolean).join(' · ').slice(0,450),dates,partyLabel,describe(kind,answers,t)].filter(Boolean).join('\n');
  const hub = '/?' + new URLSearchParams({tab:'crm-profile', dest:destinationId, lang:locale, section:'enquiries', ...(thread?{thread}:{})});
  const suggestion = specific ? t('Уточните доступные даты и итоговую стоимость.', 'Please check dates and the total price.') : t('Подберите несколько вариантов и уточните итоговую стоимость.', 'Please suggest a few options and confirm the total price.');
  const body = [context, message.trim() || suggestion].filter(Boolean).join('\n');
  const invalid = guests === null || !!(date && date < today) ||
    !!(departureDate && (!date || departureDate <= date)) || body.length > 1800;

  const triggerLabel = plan
    ? t('Отправить всё одной заявкой', 'Send as one request')
    : !specific
      ? t('Помогите мне с подбором', 'Help me find a match')
      : kind === 'dining'
        ? t('Запросить стол', 'Request a table')
        : kind === 'flowers'
          ? t('Уточнить доставку', 'Check delivery')
          : kind
            ? t('Проверить даты', 'Check dates')
            : t('Уточнить условия', 'Check terms');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || invalid || lock.current || (!free && message.trim().length < 2)) return;
    if (collectGuestInline && !guestContact.value) {
      setGuestWarn(t('Укажите имя и телефон с кодом страны.', 'Add your name and a phone number with the country code.'));
      return;
    }
    lock.current = true;
    setGuestWarn('');
    set('sending');
    try {
      await send({
        onCreated: setThread,
        ...(collectGuestInline && guestContact.value
          ? {
              clientName: guestContact.value.name,
              clientPhone: guestContact.value.phone,
              guestChannel: guestContact.value.channel,
            }
          : {}),
        ...(date ? { checkInDate: date } : {}),
        ...(departureDate ? { checkOutDate: departureDate } : {}),
        ...(guests ? { guests } : {}),
        ...(serviceId ? { serviceId } : {}),
        ...(owner ? { targetOwnerId: owner } : {}),
        ...(partner ? { partnerId: partner } : {}),
        enquiryType: type,
        subjectTitle: topic.slice(0, 180),
        message: body,
      });
      forgetSchedule(draftKey);
      set('sent');
    } catch (error) {
      set(guestCancelled(error) ? 'idle' : 'error');
      lock.current = false;
    }
  };

  const sentReceipt = (
    <div role="status" className="rounded-card bg-brand-50 p-4 text-sm text-ink space-y-3">
      <p>
        {authenticated
          ? t(
              'Заявка на подбор отправлена. Ответ появится в личном кабинете. Бронирование не оформлено.',
              'Request sent. Check your account for a reply. No booking has been made.',
            )
          : collectGuestInline && guestContact.value
            ? `${t('Заявка отправлена.', 'Request sent.')} ${replyText(guestContact.value, t)} ${t('Бронирование не оформлено.', 'No booking has been made.')}`
            : t(
                'Заявка отправлена. Ответим по указанному контакту. Бронирование не оформлено.',
                'Request sent. We will reply to the contact you gave. No booking has been made.',
              )}
      </p>
      {authenticated && (
        <a
          data-request-receipt=""
          className="flex items-center justify-center min-h-12 rounded-ctl bg-brand px-3 text-white font-semibold"
          href={hub}
        >
          {t('Открыть личный кабинет', 'Open my account')}
        </a>
      )}
      {useModal && (
        <button
          type="button"
          onClick={() => expand(false)}
          className="w-full min-h-11 rounded-ctl border border-line bg-white font-semibold text-ink cursor-pointer"
        >
          {t('Готово', 'Done')}
        </button>
      )}
    </div>
  );

  const formContent = (
    <>
      {!specific && <p>{topic}</p>}
      {plan && expanded && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            {t('Желаемая дата', 'Preferred date')}
            <BookingDate min={today} value={date} onChange={(e) => pick(e.target.value)} />
          </label>
          <label className="block">
            {t('Гостей', 'Guests')}
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              value={size}
              onChange={(e) => resize(e.target.value)}
              className="block w-full min-h-11 rounded-ctl border border-line bg-white px-3 text-base"
            />
          </label>
        </div>
      )}
      {kind && expanded && (
        <>
          {serviceId && (
            <ScheduleDraft
              key={draftKey}
              id={draftKey}
              today={today}
              data={{ ...answers, date }}
              apply={({ date: d, ...rest }) => {
                pick(d || '');
                change({ ...answers, ...rest });
              }}
            />
          )}
          <label className="block">
            {t('Желаемая дата', 'Preferred date')}
            <BookingDate min={today} value={date} onChange={(e) => pick(e.target.value)} />
          </label>
          {!!initialGuests && (
            <p className="text-xs text-muted">
              {t('Гостей в поиске', 'Guests in search')} · {initialGuests}.{' '}
              {t(
                'Чтобы изменить число гостей, укажите взрослых и детей ниже.',
                'To change the party size, enter adults and children below.',
              )}
            </p>
          )}
          <RequestFields kind={kind} data={answers} change={change} min={today} />
        </>
      )}
      {!useModal &&
        (invalid ? (
          <p role="alert">{t('Проверьте дату, число гостей и длину сообщения.', 'Check date, party size and message length.')}</p>
        ) : (
          <a
            href={buildAdminWhatsAppUrl([topic, body].join('\n'))}
            className="flex items-center justify-center min-h-11 rounded-ctl bg-brand text-white font-semibold px-3 my-2"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('Спросить в WhatsApp', 'Ask on WhatsApp')}
          </a>
        ))}
      {!useModal && (
        <p className="text-xs mb-3">
          {t(
            'Откроется черновик с параметрами поиска. Отправьте его в WhatsApp или оставьте заявку здесь.',
            'Send the draft with your search details on WhatsApp or submit a request here.',
          )}
        </p>
      )}
      <form onSubmit={handleSubmit} className="space-y-3">
        {!message && !free && (
          <button
            type="button"
            className="min-h-11 underline text-left cursor-pointer"
            onClick={() => edit(suggestion)}
          >
            {specific
              ? t('Вставить вопрос о цене и датах', 'Insert question about price and dates')
              : t('Вставить запрос вариантов и цен', 'Insert a request for options and prices')}
          </button>
        )}
        <label className="block">
          {t('Что важно учесть?', 'What matters to you?')}
          <textarea
            className="block text-base mt-1 p-3 rounded-ctl border border-line w-full bg-white"
            disabled={state === 'sending'}
            value={message}
            onChange={(e) => edit(e.target.value)}
            required={!free}
            minLength={2}
            maxLength={Math.max(1, 1799 - context.length)}
            rows={3}
            placeholder={specific ? suggestion : undefined}
          />
        </label>
        {collectGuestInline && (
          <GuestContactFields
            contact={guestContact}
            id={contactId}
            busy={state === 'sending'}
            signIn={() => {
              expand(false);
              signIn.signIn();
            }}
          />
        )}
        {guestWarn && (
          <p role="alert" className="text-sm font-medium text-danger">
            {guestWarn}
          </p>
        )}
        {invalid && useModal && (
          <p role="alert" className="text-sm font-medium text-danger">
            {t('Проверьте дату, число гостей и длину сообщения.', 'Check date, party size and message length.')}
          </p>
        )}
        <RequestSignInNote authenticated={ready} review={signIn.review} />
        <RequestReview
          title={topic}
          body={free || message.trim() ? body : context}
          notice={
            free
              ? t(
                  'Команда проверит наличие, точное время и цену. Сейчас ничего не списываем.',
                  'Our team will confirm availability, timing and price. Nothing is charged now.',
                )
              : t(
                  'Передадим команде параметры выше и ваши пожелания. Заявка не требует оплаты и не закрепляет даты.',
                  'Our team will receive these search details and your preferences. No payment or reservation is made.',
                )
          }
        />
        {state === 'error' && (
          <p role="alert" className="text-sm text-danger">
            {authenticated
              ? t(
                  'Не удалось подтвердить отправку. Проверьте заявки в личном кабинете перед повторной попыткой.',
                  'Could not confirm submission. Check your account before trying again.',
                )
              : t(
                  'Не удалось отправить заявку. Проверьте связь или напишите нам в WhatsApp.',
                  'Could not send the request. Check your connection or message us on WhatsApp.',
                )}
            {authenticated && (
              <a href={hub} className="flex min-h-11 items-center underline">
                {t('Проверить заявки', 'Check requests')}
              </a>
            )}
          </p>
        )}
        {!ready ? (
          <button
            key="login"
            className="w-full min-h-11 px-4 rounded-ctl border border-brand font-semibold text-brand disabled:opacity-50 cursor-pointer"
            type="button"
            disabled={signIn.busy}
            onClick={signIn.signIn}
          >
            {signIn.busy ? t('Входим…', 'Signing in…') : t('Войти, чтобы оставить заявку', 'Sign in to request help')}
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            disabled={invalid || (!free && message.trim().length < 2) || state === 'sending'}
            className="w-full rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold px-4 min-h-12 disabled:opacity-50 cursor-pointer"
          >
            {state === 'sending'
              ? t('Отправляем…', 'Sending…')
              : specific
                ? t('Отправить запрос', 'Send request')
                : t('Отправить заявку на подбор', 'Send matching request')}
          </button>
        )}
        {useModal && !invalid && (
          <a
            href={buildAdminWhatsAppUrl([topic, body].join('\n'))}
            className="flex items-center justify-center gap-2 min-h-11 rounded-ctl border border-brand/30 bg-white text-brand font-semibold px-3"
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            <span>{t('Спросить в WhatsApp', 'Ask on WhatsApp')}</span>
          </a>
        )}
      </form>
    </>
  );

  // Card-level inquiries open in a clean centered modal so cards stay aligned in the grid.
  if (useModal) {
    return (
      <div data-assistance="" className="inline-block">
        <button
          type="button"
          data-offer-action=""
          onClick={(e) => {
            e.stopPropagation();
            expand(true);
          }}
          className={
            state === 'sent'
              ? 'min-h-11 px-4 rounded-full bg-confirmed-50 text-confirmed border border-confirmed/30 text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer'
              : MARKET_CTA_CLASS
          }
        >
          {state === 'sent' ? (
            <>
              <Check className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('Заявка отправлена', 'Request sent')}</span>
            </>
          ) : (
            triggerLabel
          )}
        </button>
        {expanded && (
          <ModalShell
            title={topic}
            busy={state === 'sending'}
            onClose={() => expand(false)}
          >
            {state === 'sent' ? sentReceipt : formContent}
          </ModalShell>
        )}
      </div>
    );
  }

  if (state === 'sent') return sentReceipt;

  return (
    <details
      open={expanded} onToggle={e=>expand(e.currentTarget.open)} data-assistance
      className={specific?(plan?'w-full ':'')+'space-y-2 text-sm text-left text-ink':'rounded-card border bg-brand-50 p-3 mx-auto max-w-lg text-sm text-left text-ink'}
    >
      <summary className={specific?'min-h-11 px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-semibold bg-brand hover:bg-brand-hover text-white rounded-full text-center':'cursor-pointer font-semibold py-3'}>
        {triggerLabel}
      </summary>
      {formContent}
    </details>
  );
}
