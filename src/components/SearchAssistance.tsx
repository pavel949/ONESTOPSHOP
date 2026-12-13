import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import React, { useRef, useState } from 'react';
import { useLanguage } from '../i18n';
import type { EnquiryType } from '../types';

type Request = {
  onCreated?: (id:string)=>void;
  enquiryType: EnquiryType;
  subjectTitle: string;
  message: string;
};
export function SearchAssistance({
  specific,
  destinationId,
  topic,
  criteria,
  type,
  authenticated,
  login,
  send,
}: {
  key?: string;
  specific?:boolean;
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
  if (!send) return null;
  const context = criteria.filter(Boolean).join(' · ').slice(0, 450);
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
      data-assistance
      className={specific?'w-full space-y-2 text-sm text-left text-teal-950':'rounded-xl border bg-teal-50 p-3 mx-auto max-w-lg text-sm text-left text-teal-950'}
    >
      <summary className={specific?'min-h-11 py-3 cursor-pointer font-semibold bg-teal-900 hover:bg-teal-800 text-white rounded-xl text-center':'cursor-pointer font-semibold py-3'}>
        {specific?t('Уточнить условия','Check terms'):t('Помогите мне с подбором', 'Help me find a match')}
      </summary>
      {!specific && <p>{topic}</p>}
      {context && <p className="break-words text-xs my-2">{context}</p>}
      <p className="my-2">
        {t(
          'Передадим команде параметры выше и ваши пожелания. Заявка не требует оплаты и не закрепляет даты.',
          'Our team will receive these search details and your preferences. No payment or reservation is made.',
        )}
      </p>
      <a href={buildAdminWhatsAppUrl([topic,context,suggestion].filter(Boolean).join('\n'))}
        className="flex items-center justify-center min-h-11 rounded-xl bg-teal-900 text-white font-semibold px-3 my-2"
        target="_blank" rel="noopener noreferrer">
        {t('Спросить в WhatsApp', 'Ask on WhatsApp')}
      </a>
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
            if (lock.current || message.trim().length < 2) return;
            lock.current = true;
            set('sending');
            try {
              await send({
                onCreated:setThread,
                enquiryType: type,
                subjectTitle: topic.slice(0, 180),
                message: [context, message.trim()].filter(Boolean).join('\n'),
              });
              set('sent');
            } catch {
              set('error');
              lock.current = false;
            }
          }}
        >
          {!message && <button type="button" className="min-h-11 underline text-left"
            onClick={() => edit(suggestion)}>{specific?t('Вставить вопрос о цене и датах','Insert question about price and dates'):t('Вставить запрос вариантов и цен','Insert a request for options and prices')}</button>}
          <label>
            {t('Что важно учесть?', 'What matters to you?')}
            <textarea
              className="block mt-1 p-3 rounded-xl border w-full bg-white"
              disabled={state === 'sending'}
              value={message}
              onChange={(e) => edit(e.target.value)}
              required
              minLength={2}
              maxLength={1400}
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
            disabled={message.trim().length < 2 || state === 'sending'}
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
