import {GuestOffers} from './GuestOffers';
import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import { useLanguage } from '../i18n';
import { markNotificationRead, type AppNotification } from '../services/realtime';

interface Props {
  uid: string;
  notifications: AppNotification[];
  onOpen: (note: AppNotification) => void;
}

function timeLabel(createdAt: unknown, isRu: boolean): string {
  const ts = createdAt as { toDate?: () => Date } | undefined;
  const d = ts?.toDate?.();
  if (!d) return '';
  return d.toLocaleString(isRu ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function NotificationInbox({ uid, notifications, onOpen }: Props) {
  const { t, lang } = useLanguage();
  const isRu = lang === 'ru';
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((n) => !n.read);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const openNote = (n: AppNotification) => {
    if (!n.read) markNotificationRead(uid, n.id).catch(() => undefined);
    setOpen(false);
    onOpen(n);
  };

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={t('Уведомления', 'Notifications')}
        aria-expanded={open}
        className="relative w-9 h-9 inline-flex items-center justify-center bg-white border border-line hover:border-brand/40 rounded-full transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4 text-ink" strokeWidth={1.75} />
        {unread.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B4442C] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
            {unread.length > 9 ? '9+' : unread.length}
          </span>
        )}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-[340px] max-w-[calc(100vw-24px)] bg-white border border-line rounded-2xl shadow-[0_12px_40px_rgba(20,23,26,0.12)] overflow-hidden z-50"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-ink/[0.06]">
            <span className="text-panel text-ink">{t('Уведомления', 'Notifications')}</span>
            {unread.length > 0 && (
              <button
                type="button"
                onClick={() => unread.forEach((n) => markNotificationRead(uid, n.id).catch(() => undefined))}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> {t('Прочитать все', 'Mark all read')}
              </button>
            )}
          </div>
          <ul className="max-h-[380px] overflow-y-auto divide-y divide-[#14171A]/[0.05]">
            <GuestOffers key={uid} uid={uid} />
            {notifications.length === 0 && (
              <li className="px-4 py-8 text-center text-sm text-ink/55">
                {t('Нет служебных уведомлений', 'No service notifications')}
              </li>
            )}
            {notifications.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => openNote(n)}
                  className={`w-full text-left px-4 py-3 flex gap-3 hover:bg-mist cursor-pointer ${n.read ? '' : 'bg-brand/[0.03]'}`}
                >
                  <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-brand'}`} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{isRu ? n.titleRu : n.titleEn}</span>
                    {(isRu ? n.bodyRu : n.bodyEn) && (
                      <span className={n.kind?.startsWith("stay_")?"block text-xs text-ink/65":"block text-xs text-ink/65 line-clamp-2"}>{isRu ? n.bodyRu : n.bodyEn}</span>
                    )}
                    <span className="block text-[11px] text-ink/45 mt-0.5">{timeLabel(n.createdAt, isRu)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
