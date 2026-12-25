import {GuestRequests, guestCancelled} from './GuestRequest';
import {RequestSignInNote, useRequestSignIn} from './RequestSignIn';
import {RequestReview,ScheduleDraft} from './RequestReview'
import {forgetSchedule} from '../domain/requestDraft'
import {RequestFields,describe,BookingDate,type Kind,type Answers} from './RequestFields'
import {destinationDay} from '../domain/destinationClock'
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import React, { useContext, useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import type { EnquiryType } from '../types';

type Request = {
  onCreated?: (id:string)=>void;
  serviceId?:string; checkInDate?:string; checkOutDate?:string; guests?:number; targetOwnerId?:string; partnerId?:string;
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
  const ready = useContext(GuestRequests) || authenticated;
  const [state, set] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, edit] = useState('');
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
  if (!send) return null;
  const dates = departureDate ? [date,departureDate].join(' — ') : date;
  const context = [criteria.filter(Boolean).join(' · ').slice(0,450),dates,partyLabel,describe(kind,answers,t)].filter(Boolean).join('\n');
  const hub = '/?' + new URLSearchParams({tab:'crm-profile', dest:destinationId, lang:locale, section:'enquiries', ...(thread?{thread}:{})});
  const suggestion = specific ? t('Уточните доступные даты и итоговую стоимость.', 'Please check dates and the total price.') : t('Подберите несколько вариантов и уточните итоговую стоимость.', 'Please suggest a few options and confirm the total price.');
  const body = [context, message.trim() || suggestion].filter(Boolean).join('\n');
  const invalid = guests === null || !!(date && date < today) ||
    !!(departureDate && (!date || departureDate <= date)) || body.length > 1800;
  if (state === 'sent')
    return (
      <p
        role="status"
        className="rounded-card bg-brand-50 p-4 text-sm text-ink"
      >
        {authenticated ? t(
          'Заявка на подбор отправлена. Ответ появится в личном кабинете. Бронирование не оформлено.',
          'Request sent. Check your account for a reply. No booking has been made.',
        ) : t('Заявка отправлена. Ответим по указанному контакту. Бронирование не оформлено.', 'Request sent. We will reply to the contact you gave. No booking has been made.')}
        {authenticated && <a data-request-receipt="" className="mt-2 flex items-center justify-center min-h-12 rounded-ctl bg-brand px-3 text-white font-semibold" href={hub}>
          {t('Открыть личный кабинет','Open my account')}
        </a>}
      </p>
    );
  return (
    <details
      open={expanded} onToggle={e=>expand(e.currentTarget.open)} data-assistance
      className={specific?'w-full space-y-2 text-sm text-left text-ink':'rounded-card border bg-brand-50 p-3 mx-auto max-w-lg text-sm text-left text-ink'}
    >
      <summary className={specific?'min-h-11 px-4 py-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-semibold bg-brand hover:bg-brand-hover text-white rounded-full text-center':'cursor-pointer font-semibold py-3'}>
        {plan?t('Отправить всё одной заявкой','Send as one request'):kind==='yacht'?t('Проверить яхту на мои даты','Check yacht availability'):kind==='dining'?t('Запросить столик','Request a table'):kind==='tour'?t('Уточнить даты и цену','Check dates and price'):specific?t('Уточнить условия','Check terms'):t('Помогите мне с подбором', 'Help me find a match')}
      </summary>
      {!specific && <p>{topic}</p>}
      {plan&&expanded&&<div className="grid grid-cols-2 gap-2">
        <label className="block">{t('Желаемая дата','Preferred date')}<BookingDate min={today} value={date} onChange={e=>pick(e.target.value)}/></label>
        <label className="block">{t('Гостей','Guests')}<input type="number" inputMode="numeric" min={1} max={100} value={size} onChange={e=>resize(e.target.value)} className="block w-full min-h-11 rounded-ctl border border-line bg-white px-3 text-base"/></label>
      </div>}
      {kind&&expanded&&<>
        {serviceId&&<ScheduleDraft key={draftKey} id={draftKey} today={today} data={{...answers,date}} apply={({date,...rest})=>{pick(date||'');change({...answers,...rest})}}/>}
        <label className="block mt-3">{t('Желаемая дата','Preferred date')}<BookingDate min={today} value={date} onChange={e=>pick(e.target.value)}/></label>
        {!!initialGuests&&<p>{t('Гостей в поиске','Guests in search')} · {initialGuests}. {t('Чтобы изменить число гостей, укажите взрослых и детей ниже.','To change the party size, enter adults and children below.')}</p>}
        <RequestFields kind={kind} data={answers} change={change} min={today}/>
      </>}
      {invalid?<p role="alert">{t('Проверьте дату, число гостей и длину сообщения.','Check date, party size and message length.')}</p>:<a href={buildAdminWhatsAppUrl([topic,body].join('\n'))}
        className="flex items-center justify-center min-h-11 rounded-ctl bg-brand text-white font-semibold px-3 my-2"
        target="_blank" rel="noopener noreferrer">
        {t('Спросить в WhatsApp', 'Ask on WhatsApp')}
      </a>}
      <p className="text-xs mb-3">{t('Откроется черновик с параметрами поиска. Отправьте его в WhatsApp или оставьте заявку здесь.',
        'Send the draft with your search details on WhatsApp or submit a request here.')}</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ready || invalid || lock.current || (!free&&message.trim().length < 2)) return;
            lock.current = true;
            set('sending');
            try {
              await send({
                onCreated:setThread,
                ...(date?{checkInDate:date}:{}),
                ...(departureDate?{checkOutDate:departureDate}:{}),
                ...(guests?{guests}:{}),
                ...(serviceId?{serviceId}:{}),...(owner?{targetOwnerId:owner}:{}),...(partner?{partnerId:partner}:{}),
                enquiryType: type,
                subjectTitle: topic.slice(0, 180),
                message: body,
              });
              forgetSchedule(draftKey);set('sent');
            } catch (error) {
              set(guestCancelled(error) ? 'idle' : 'error');
              lock.current = false;
            }
          }}
        >
          {!message && !free && <button type="button" className="min-h-11 underline text-left"
            onClick={() => edit(suggestion)}>{specific?t('Вставить вопрос о цене и датах','Insert question about price and dates'):t('Вставить запрос вариантов и цен','Insert a request for options and prices')}</button>}
          <label>
            {t('Что важно учесть?', 'What matters to you?')}
            <textarea
              className="block text-base mt-1 p-3 rounded-ctl border w-full bg-white"
              disabled={state === 'sending'}
              value={message}
              onChange={(e) => edit(e.target.value)}
              required={!free}
              minLength={2}
              maxLength={Math.max(1,1799-context.length)}
              rows={3}
            />
          </label>
          <RequestSignInNote authenticated={ready} review={signIn.review}/>
          <RequestReview title={topic} body={free || message.trim() ? body : context}
            notice={free ? undefined : t(
              'Передадим команде параметры выше и ваши пожелания. Заявка не требует оплаты и не закрепляет даты.',
              'Our team will receive these search details and your preferences. No payment or reservation is made.',
            )}/>
          {state === 'error' && (
            <p role="alert">
              {t(
                'Не удалось подтвердить отправку. Проверьте заявки в личном кабинете перед повторной попыткой.',
                'Could not confirm submission. Check your account before trying again.',
              )}
              <a href={hub} className="flex min-h-11 items-center underline">{t('Проверить заявки','Check requests')}</a>
            </p>
          )}
          {!ready ? (
            <button key="login" className="w-full min-h-11 px-4 rounded-ctl border border-brand font-semibold text-brand disabled:opacity-50"
              type="button" disabled={signIn.busy} onClick={signIn.signIn}>
              {signIn.busy ? t('Входим…','Signing in…') : t('Войти, чтобы оставить заявку', 'Sign in to request help')}
            </button>
          ) : <button
            key="send" type="submit"
            disabled={invalid||(!free&&message.trim().length < 2) || state === 'sending'}
            className="w-full rounded-ctl bg-brand text-white px-4 mt-2 min-h-11 disabled:opacity-50"
          >
            {state === 'sending'
              ? t('Отправляем…', 'Sending…')
              : specific?t('Отправить запрос','Send request'):t('Отправить заявку на подбор', 'Send matching request')}
          </button>}
        </form>
    </details>
  );
}
