import React, { useRef, useState } from 'react';
import type { CustomerEnquiry } from '../types';
import { dailyInbox } from '../domain/dailyInbox';
import { askConfirm } from './ConfirmDialog';
import { useLanguage } from '../i18n';

export type QuickReply = (input: {
  enquiryId: string;
  reviewed: CustomerEnquiry;
  text: string;
  nextStatus: 'scheduled' | 'replied';
}) => Promise<void>;

export default function DailyInbox({
  rows,
  destination,
  reply,
  open,
}: {
  rows: CustomerEnquiry[];
  destination: string;
  reply?: QuickReply;
  open: () => void;
  key?: string;
}) {
  const { t } = useLanguage();
  const [text, setText] = useState('');
  const [urgent, filter] = useState(false);
  const [limit, more] = useState(5);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [notice, say] = useState('');
  const [drafts, edit] = useState<Record<string, string>>({});
  const items = dailyInbox(rows, destination, text, urgent);
  if (!items.length && !text && !urgent && !notice) return null;
  return (
    <section
      className="rounded-card border border-line bg-white p-4 space-y-3"
      aria-label={t('Очередь ответов','Reply queue')}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-lg">{t('Вопросы клиентов','Client questions')} · {items.length}</h3>
        <button
          type="button"
          className="min-h-11 underline text-brand"
          onClick={open}
        >
          {t('Все обращения','All enquiries')}
        </button>
      </div>
      <p className="text-muted">
        {t('Сначала срочные обращения, затем самые ранние. Здесь же появятся вопросы клиентов после согласования даты.',
          'Urgent enquiries come first, followed by the oldest. Follow-up questions after a date is agreed also appear here.')}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          className="min-w-0 w-full sm:w-auto flex-auto min-h-11 rounded-ctl border border-line px-3"
          aria-label={t('Поиск в очереди ответов','Search reply queue')}
          placeholder={t('Клиент, телефон, тема или ID','Customer, phone, subject or ID')}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            more(5);
          }}
        />
        <label className="min-h-11 flex gap-2 items-center">
          <input
            type="checkbox"
            checked={urgent}
            onChange={(e) => {
              filter(e.target.checked);
              more(5);
            }}
          />
          {t('Только срочные','Urgent only')}
        </label>
      </div>
      <p role="status" className="font-medium">
        {notice}
      </p>
      {!items.length && (
        <p>
          {urgent || text
            ? t('По этим условиям обращений нет.','No matching enquiries.')
            : t('Сейчас в очереди нет обращений.','The reply queue is empty.')}
        </p>
      )}
      {items.slice(0, limit).map(({ row, day }) => {
        const draft = drafts[row.id] || '';
        return (
          <details
            key={row.id}
            className="border-t pt-3 space-y-3 [overflow-wrap:anywhere]"
          >
            <summary className="cursor-pointer min-h-11">
              {row.urgency === 'urgent' && (
                <strong className="text-danger">{t('Срочно','Urgent')} · </strong>
              )}
              {row.subjectTitle} · {row.clientName}
              <span className="block mt-1 text-muted">
                {day || t('Дата не указана','No date')}
                {row.status === 'scheduled' ? ' · '+t('Дата согласована','Date agreed') : ''} ·{' '}
                {row.id}
              </span>
            </summary>
            <p className="whitespace-pre-wrap">
              {row.messages?.at(-1)?.text || row.message}
            </p>
            {reply && (
              <form
                className="space-y-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!draft.trim() || sending.current) return;
                  sending.current = true;
                  setBusy(true);
                  say('');
                  try {
                    if (!await askConfirm(t('Отправить ответ гостю?', 'Send this reply to the guest?')+'\n' + row.clientName + ' · ' + row.subjectTitle)) return;
                    await reply({
                      enquiryId: row.id,
                      reviewed: row,
                      text: draft.trim(),
                      nextStatus:
                        row.status === 'scheduled' &&
                        !row.subjectTitle?.startsWith('Table request · ')
                          ? 'scheduled'
                          : 'replied',
                    });
                    edit((prev) => ({ ...prev, [row.id]: '' }));
                    say(t('Ответ отправлен. Переписка сохранена в обращениях.','Reply sent. The conversation is saved in Enquiries.'));
                  } catch {
                    say(
                      t('Ответ не подтверждён. Проверьте переписку перед повторной отправкой.','Reply unconfirmed. Check the conversation before sending again.'),
                    );
                  } finally {
                    sending.current = false;
                    setBusy(false);
                  }
                }}
              >
                <textarea
                  className="w-full p-3 border border-line rounded-ctl"
                  rows={3}
                  maxLength={1000}
                  disabled={busy}
                  aria-label={t('Ответ по обращению','Reply to enquiry')+' '+row.id}
                  placeholder={t('Ваш ответ клиенту','Your reply to the customer')}
                  value={draft}
                  onChange={(e) => {
                    const value = e.target.value;
                    edit((prev) => ({ ...prev, [row.id]: value }));
                  }}
                />
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  className="min-h-11 bg-brand text-white rounded-ctl px-4 disabled:opacity-50"
                >
                  {t('Ответить клиенту','Reply to customer')}
                </button>
              </form>
            )}
          </details>
        );
      })}
      {items.length > limit && (
        <button
          type="button"
          className="min-h-11 underline"
          onClick={() => more(limit + 5)}
        >
          {t('Показать ещё','Show more')}
        </button>
      )}
    </section>
  );
}
