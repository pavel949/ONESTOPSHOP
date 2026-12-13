import React, { useRef, useState } from 'react';
import type { CustomerEnquiry } from '../types';
import { dailyInbox } from '../domain/dailyInbox';

export type QuickReply = (input: {
  enquiryId: string;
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
  const [text, setText] = useState('');
  const [urgent, filter] = useState(false);
  const [limit, more] = useState(5);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [notice, say] = useState('');
  const [drafts, edit] = useState<Record<string, string>>({});
  const items = dailyInbox(rows, destination, text, urgent);
  return (
    <section
      className="rounded-2xl border border-stone-200 bg-white p-4 space-y-3"
      aria-label="Очередь ответов"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold text-lg">Ждут ответа · {items.length}</h3>
        <button
          type="button"
          className="min-h-11 underline text-teal-900"
          onClick={open}
        >
          Все обращения
        </button>
      </div>
      <p className="text-stone-600">
        Сначала срочные обращения, затем самые ранние. Здесь же появятся вопросы
        клиентов после согласования даты.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          className="min-w-0 w-full sm:w-auto flex-auto min-h-11 rounded-xl border border-stone-300 px-3"
          aria-label="Поиск в очереди ответов"
          placeholder="Клиент, телефон, тема или ID"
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
          Только срочные
        </label>
      </div>
      <p role="status" className="font-medium">
        {notice}
      </p>
      {!items.length && (
        <p>
          {urgent || text
            ? 'По этим условиям обращений нет.'
            : 'Сейчас в очереди нет обращений.'}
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
                <strong className="text-red-800">Срочно · </strong>
              )}
              {row.subjectTitle} · {row.clientName}
              <span className="block mt-1 text-stone-600">
                {day || 'Дата не указана'}
                {row.status === 'scheduled' ? ' · Дата согласована' : ''} ·{' '}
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
                    await reply({
                      enquiryId: row.id,
                      text: draft.trim(),
                      nextStatus:
                        row.status === 'scheduled' &&
                        !row.subjectTitle?.startsWith('Table request · ')
                          ? 'scheduled'
                          : 'replied',
                    });
                    edit((prev) => ({ ...prev, [row.id]: '' }));
                    say('Ответ отправлен. Переписка сохранена в обращениях.');
                  } catch {
                    say(
                      'Ответ не подтверждён. Проверьте переписку перед повторной отправкой.',
                    );
                  } finally {
                    sending.current = false;
                    setBusy(false);
                  }
                }}
              >
                <textarea
                  className="w-full p-3 border border-stone-300 rounded-xl"
                  rows={3}
                  maxLength={1000}
                  disabled={busy}
                  aria-label={'Ответ по обращению ' + row.id}
                  placeholder="Ваш ответ клиенту"
                  value={draft}
                  onChange={(e) => {
                    const value = e.target.value;
                    edit((prev) => ({ ...prev, [row.id]: value }));
                  }}
                />
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  className="min-h-11 bg-teal-900 text-white rounded-xl px-4 disabled:opacity-50"
                >
                  Ответить клиенту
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
          Показать ещё
        </button>
      )}
    </section>
  );
}
