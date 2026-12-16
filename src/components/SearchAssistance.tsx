import {RequestReview,ScheduleDraft} from './RequestReview'
import {forgetSchedule} from '../domain/requestDraft'
import {RequestFields,describe,BookingDate,type Kind,type Answers} from './RequestFields'
import {destinationDay} from '../domain/destinationClock'
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import React, { useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import type { EnquiryType } from '../types';

type Request = {
  onCreated?: (id:string)=>void;
  serviceId?:string; checkInDate?:string; guests?:number; targetOwnerId?:string; partnerId?:string;
  enquiryType: EnquiryType;
  subjectTitle: string;
  message: string;
};
// Search supplies a total only. An explicit breakdown replaces it without assuming ages.
export function requestedParty(initial:number|undefined,answers:Answers){
 if(!answers.adults&&!answers.children)return !initial?undefined:Number.isInteger(initial)&&initial>0&&initial<=100?initial:null
 const adults=Number(answers.adults),children=Number(answers.children||0)
 return Number.isInteger(adults)&&adults>0&&Number.isInteger(children)&&children>=0&&adults+children<=100?adults+children:null
}
export function SearchAssistance({
  specific,kind,initialGuests,initialDate,serviceId,owner,partner,
  destinationId,
  topic,
  criteria,
  type,
  authenticated,
  login,
  send,
}: {
  key?: string;
  serviceId?:string; owner?:string; partner?:string;
  specific?:boolean; initialGuests?:number; kind?:Kind; initialDate?:string;
  destinationId: string;
  topic: string;
  criteria: string[];
  type: EnquiryType;
  authenticated: boolean;
  login: () => void;
  send?: (request: Request) => Promise<void>;
}) {
  const { t, lang } = useLanguage();
  const [state, set] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [message, edit] = useState('');
  const [thread, setThread] = useState('');
  const lock = useRef(false);
  const [answers,change]=useState<Answers>({})
  const [chosen,pick]=useState('')
  const draftKey=JSON.stringify([destinationId,kind,serviceId])
  const date=chosen||initialDate||''
  const today=destinationDay(destinationId)
  const [expanded,expand]=useState(false)
  const guests=requestedParty(initialGuests,answers)
  const partyLabel=guests&&initialGuests?t('Гостей','Guests')+' · '+guests:''
  const invalid=guests===null||!!(date&&date<today)||contextLength()>1800
  function contextLength(){return partyLabel.length+describe(kind,answers,t).length+criteria.join(' · ').slice(0,450).length+message.trim().length+16}
  if (!send) return null;
  const context = [criteria.filter(Boolean).join(' · ').slice(0,450),date,partyLabel,describe(kind,answers,t)].filter(Boolean).join('\n');
  const hub = '/?' + new URLSearchParams({tab:'crm-profile', dest:destinationId, lang, section:'enquiries', ...(thread?{thread}:{})});
  const suggestion = specific ? t('Уточните доступные даты и итоговую стоимость.', 'Please check dates and the total price.') : t('Подберите несколько вариантов и уточните итоговую стоимость.', 'Please suggest a few options and confirm the total price.');
  if (state === 'sent')
    return (
      <p
        role="status"
        className="rounded-xl bg-teal-50 p-4 text-sm text-teal-950"
      >
        {t(
          'Заявка на подбор отправлена. Ответ появится в личном кабинете. Бронирование не оформлено.',
          'Request sent. Check your account for a reply. No booking has been made.',
        )}
        <a className="flex items-center min-h-11 underline font-semibold" href={hub}>
          {t('Открыть личный кабинет','Open my account')}
        </a>
      </p>
    );
  return (
    <details
      open={expanded} onToggle={e=>expand(e.currentTarget.open)} data-assistance
      className={specific?'w-full space-y-2 text-sm text-left text-teal-950':'rounded-xl border bg-teal-50 p-3 mx-auto max-w-lg text-sm text-left text-teal-950'}
    >
      <summary className={specific?'min-h-11 py-3 cursor-pointer font-semibold bg-teal-900 hover:bg-teal-800 text-white rounded-xl text-center':'cursor-pointer font-semibold py-3'}>
        {kind==='yacht'?t('Проверить яхту на мои даты','Check yacht availability'):kind==='dining'?t('Запросить столик','Request a table'):kind==='tour'?t('Уточнить даты и цену','Check dates and price'):specific?t('Уточнить условия','Check terms'):t('Помогите мне с подбором', 'Help me find a match')}
      </summary>
      {!specific && <p>{topic}</p>}
      {kind&&expanded&&<>
        {serviceId&&<ScheduleDraft key={draftKey} id={draftKey} today={today} data={{...answers,date}} apply={({date,...rest})=>{pick(date||'');change({...answers,...rest})}}/>}
        <label className="block mt-3">{t('Желаемая дата','Preferred date')}<BookingDate min={today} value={date} onChange={e=>pick(e.target.value)}/></label>
        {!!initialGuests&&<p>{t('Гостей в поиске','Guests in search')} · {initialGuests}. {t('Чтобы изменить число гостей, укажите взрослых и детей ниже.','To change the party size, enter adults and children below.')}</p>}
        <RequestFields kind={kind} data={answers} change={change} min={today}/>
      </>}
      {kind?<RequestReview title={topic} body={[context,message.trim()].filter(Boolean).join('\n')}/>:context && <p className="break-words whitespace-pre-line text-sm my-2">{context}</p>}
      {!kind&&<p className="my-2">
        {t(
          'Передадим команде параметры выше и ваши пожелания. Заявка не требует оплаты и не закрепляет даты.',
          'Our team will receive these search details and your preferences. No payment or reservation is made.',
        )}
      </p>}
      {invalid?<p role="alert">{t('Проверьте дату, число гостей и длину сообщения.','Check date, party size and message length.')}</p>:<a href={buildAdminWhatsAppUrl([topic,context,message.trim()||suggestion].filter(Boolean).join('\n'))}
        className="flex items-center justify-center min-h-11 rounded-xl bg-teal-900 text-white font-semibold px-3 my-2"
        target="_blank" rel="noopener noreferrer">
        {t('Спросить в WhatsApp', 'Ask on WhatsApp')}
      </a>}
      <p className="text-xs mb-3">{t('Откроется черновик с параметрами поиска. Отправьте его в WhatsApp или оставьте заявку здесь.',
        'Send the draft with your search details on WhatsApp or submit a request here.')}</p>
      {!authenticated ? (
        <button className="min-h-11 underline" type="button" onClick={login}>
          {t('Войти, чтобы оставить заявку', 'Sign in to request help')}
        </button>
      ) : (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (invalid || lock.current || (!kind&&message.trim().length < 2)) return;
            lock.current = true;
            set('sending');
            try {
              await send({
                onCreated:setThread,
                ...(date?{checkInDate:date}:{}),
                ...(guests?{guests}:{}),
                ...(serviceId?{serviceId}:{}),...(owner?{targetOwnerId:owner}:{}),...(partner?{partnerId:partner}:{}),
                enquiryType: type,
                subjectTitle: topic.slice(0, 180),
                message: [context, message.trim()||suggestion].filter(Boolean).join('\n'),
              });
              forgetSchedule(draftKey);set('sent');
            } catch {
              set('error');
              lock.current = false;
            }
          }}
        >
          {!message && !kind && <button type="button" className="min-h-11 underline text-left"
            onClick={() => edit(suggestion)}>{specific?t('Вставить вопрос о цене и датах','Insert question about price and dates'):t('Вставить запрос вариантов и цен','Insert a request for options and prices')}</button>}
          <label>
            {t('Что важно учесть?', 'What matters to you?')}
            <textarea
              className="block mt-1 p-3 rounded-xl border w-full bg-white"
              disabled={state === 'sending'}
              value={message}
              onChange={(e) => edit(e.target.value)}
              required={!kind}
              minLength={2}
              maxLength={Math.max(1,1799-context.length)}
              rows={3}
            />
          </label>
          {state === 'error' && (
            <p role="alert">
              {t(
                'Не удалось подтвердить отправку. Проверьте заявки в личном кабинете перед повторной попыткой.',
                'Could not confirm submission. Check your account before trying again.',
              )}
              <a href={hub} className="flex min-h-11 items-center underline">{t('Проверить заявки','Check requests')}</a>
            </p>
          )}
          <button
            type="submit"
            disabled={invalid||(!kind&&message.trim().length < 2) || state === 'sending'}
            className="rounded-xl bg-teal-900 text-white px-4 mt-2 min-h-11 disabled:opacity-50"
          >
            {state === 'sending'
              ? t('Отправляем…', 'Sending…')
              : specific?t('Отправить запрос','Send request'):t('Отправить заявку на подбор', 'Send matching request')}
          </button>
        </form>
      )}
    </details>
  );
}
