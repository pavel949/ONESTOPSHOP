import { staySummary } from '../domain/crmRequests';
import {ResortRequest} from './ResortRequest'
import React, { useState } from 'react';
import type { CustomerEnquiry } from '../types';
import { useLanguage } from '../i18n';
import { needsAnswer } from '../domain/dailyInbox';
import type { Opportunity } from '../domain/crm';

export default function CrmCases({
  initialNew = false,
  rows,
  open,
  ready,
  bookingIds,
  deal,
  saved,
  team,
  showBooking,
}: {
  initialNew?: boolean;
  rows: CustomerEnquiry[];
  open: (id: string) => void;
  ready: boolean;
  bookingIds: Set<string>;
  deal?: (r: CustomerEnquiry) => void;
  saved: Record<string, Opportunity>;
  team: Record<string, string>;
  showBooking: (id: string) => void;
}) {
  const { t } = useLanguage();
  const [text, search] = useState('');
  const [kind,setKind]=useState('');
  const [list, view] = useState(false);
  const [onlyNew, newOnly] = useState(initialNew);
  const [urgent, filter] = useState(false);
  const [answer, waiting] = useState(false);
  const stages = {
    new: t('Новые', 'New'),
    replied: t('Ответили', 'Replied'),
    scheduled: t('Дата согласована', 'Scheduled'),
    closed: t('Закрыты', 'Closed'),
  };
  const term = text.trim().toLowerCase();
  const found = rows.filter(
    (r) =>
      (!kind || r.enquiryType===kind) &&
      (!onlyNew || r.status === 'new') &&
      (!urgent || r.urgency === 'urgent') &&
      (!answer || needsAnswer(r)) &&
      [
        r.clientName,
        r.clientEmail,
        r.id,
        r.subjectTitle,
        r.serviceId,
        r.partnerId,
        r.checkInDate,
        r.checkOutDate,
        r.propertyCode, r.propertyId, staySummary(r,t),
        r.relatedBookingId,
        r.clientPhone,
        r.unitName,
        r.message,
        r.messages?.at(-1)?.text,
      ].some((v) => v?.toLowerCase().includes(term)),
  );
  const pill =
    'min-h-11 px-3 rounded-ctl border border-line text-sm aria-pressed:bg-brand-hover aria-pressed:text-white';
  const card = (r: CustomerEnquiry, stay = staySummary(r,t)) => (
    <article
      key={r.id}
      className="rounded-card border border-line bg-white p-3 space-y-2 text-sm [overflow-wrap:anywhere]"
    >
      <ResortRequest row={r} admin t={t}/>
      <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
        <span className="font-mono">{r.id}</span>
        {list && <span>{stages[r.status]}</span>}
      </div>
      {r.urgency === 'urgent' && (
        <strong className="text-danger">{t('Срочно', 'Urgent')}</strong>
      )}
      <h4 className="font-semibold">{r.subjectTitle}</h4>
      <p>{r.clientName}</p>
      {deal && saved[r.id] && <p className="rounded-ctl bg-mist p-2">
        {t('Администратор сделки','Deal administrator')} · {team[saved[r.id].assigned] || t('Проверить назначение','Check assignment')}
        <span className="block">{saved[r.id].action || '—'} · {saved[r.id].due || '—'}</span>
      </p>}
      {deal && (
        <button
          type="button"
          className="min-h-11 w-full rounded-ctl border border-line"
          onClick={() => deal(r)}
        >
          {saved[r.id] ? t('Открыть сделку','Open deal') : t('Создать сделку','Create deal')}
        </button>
      )}
      <p className="text-xs text-muted">
        {[r.propertyCode, stay || r.unitName,
           r.serviceId && t('Предложение ','Listing ')+r.serviceId,
           !stay && r.guests && t('Гостей ','Guests ')+r.guests,
           !stay && r.checkInDate && t('Дата услуги ','Requested date ')+r.checkInDate,
           !stay && r.checkOutDate && t('До ','Until ')+r.checkOutDate,
           r.createdAtText && t('Создано ','Created ')+r.createdAtText]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {r.relatedBookingId &&
        (bookingIds.has(r.relatedBookingId) ? (
          <button
            type="button"
            className="underline min-h-11 text-left"
            onClick={() => showBooking(r.relatedBookingId!)}
          >
            {t('Бронь', 'Booking')} · {r.relatedBookingId}
          </button>
        ) : (
          <p>
            {t('Заказ', 'Order')} · {r.relatedBookingId}
          </p>
        ))}
      <button
        type="button"
        className="min-h-11 text-brand font-medium w-full rounded-ctl bg-brand-50"
        onClick={() => open(r.id)}
      >
        {needsAnswer(r)
          ? t('Открыть и ответить', 'Open and reply')
          : t('Переписка', 'Conversation')}
      </button>
    </article>
  );
  return (
    <section data-desk className="space-y-4 min-w-0">
      <div className="flex flex-wrap gap-2">
        <select className={pill} aria-label={t('Тип обращения','Enquiry type')} value={kind} onChange={e=>setKind(e.target.value)}>
          <option value="">{t('Все обращения','All enquiries')}</option>
          <option value="experience_enquiry">{t('Впечатления и рестораны','Experiences and dining')}</option>
          <option value="service_enquiry">{t('Услуги','Services')}</option>
        </select>
        <input
          type="search"
          value={text}
          onChange={(e) => search(e.target.value)}
          aria-label={t('Поиск обращений', 'Search enquiries')}
          placeholder={t(
            'Клиент, обращение или заказ',
            'Customer, enquiry or order',
          )}
          className="min-h-11 min-w-0 flex-1 basis-60 rounded-ctl border border-line px-3 text-sm"
        />
        <button
          type="button"
          aria-pressed={!list}
          className={pill}
          onClick={() => view(false)}
        >
          {t('Доска', 'Board')}
        </button>
        <button
          type="button"
          aria-pressed={list}
          className={pill}
          onClick={() => view(true)}
        >
          {t('Список', 'List')}
        </button>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <button
          type="button"
          className={pill}
          aria-pressed={onlyNew}
          onClick={() => newOnly(!onlyNew)}
        >
          {t('Только новые', 'New only')}
        </button>
        <button
          type="button"
          className={pill}
          aria-pressed={answer}
          onClick={() => waiting(!answer)}
        >
          {t('Ждут ответа', 'Awaiting reply')}
        </button>
        <button
          type="button"
          className={pill}
          aria-pressed={urgent}
          onClick={() => filter(!urgent)}
        >
          {t('Срочные', 'Urgent')}
        </button>
        {ready && (
          <span role="status" className="text-sm text-muted">
            {t('Найдено', 'Found')} · {found.length}
          </span>
        )}
      </div>
      {!ready ? (
        <p role="status">
          {t('Ждём данные с сервера…', 'Waiting for server data…')}
        </p>
      ) : !rows.length ? (
        <p>
          {t(
            'Новые обращения появятся здесь.',
            'New enquiries will appear here.',
          )}
        </p>
      ) : !found.length ? (
        <div className="text-sm">
          {t('Обращений по этим условиям нет.', 'No matching enquiries.')}{' '}
          <button type="button"
            className="underline min-h-11"
            onClick={() => {
              search('');
              filter(false);
              waiting(false);
              newOnly(false);
              setKind('');
            }}
          >
            {t('Сбросить фильтры', 'Reset filters')}
          </button>
        </div>
      ) : list ? (
        <div className="grid gap-3">{found.map(row=>card(row))}</div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {(Object.keys(stages) as CustomerEnquiry['status'][]).map((stage) => {
            const group = found.filter((r) => r.status === stage);
            return (
              <div
                key={stage}
                className="min-w-0 bg-mist rounded-card p-3 space-y-3"
              >
                <h3 className="flex justify-between text-sm font-semibold gap-1">
                  {stages[stage]}
                  <span className="bg-white rounded-full px-2">
                    {group.length}
                  </span>
                </h3>
                {group.map(row=>card(row))}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
