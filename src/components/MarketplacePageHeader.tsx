import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, Headphones, Heart, MapPin, MessageCircle, Phone, Send, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  ADMIN_WHATSAPP_DISPLAY,
  ADMIN_WHATSAPP_NUMBER,
  buildAdminTelegramUrl,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';

function TeamContactDialog({
  onClose,
  message,
}: {
  onClose: () => void;
  message: string;
}) {
  const { t } = useLanguage();
  const dialogRef = useRef<HTMLDialogElement>(null);
  // Layout effect: closing must happen before React removes the element, or focus is lost.
  // showModal, not the open attribute: it moves focus in, closes on Escape and returns focus to the button.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog?.open) dialog?.showModal();
    return () => dialog?.close();
  }, []);
  const btn =
    'min-h-11 w-full px-4 py-2.5 rounded-card text-sm font-semibold inline-flex items-center justify-between gap-3 transition-colors';
  return (
    <dialog
      ref={dialogRef}
      aria-label={t('Команда на Пхукете', 'Our Phuket team')}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 m-auto w-[min(420px,calc(100vw-2rem))] rounded-card border border-line bg-white p-0 text-ink shadow-[0_24px_60px_rgba(20,23,26,0.22)] backdrop:bg-ink/45 backdrop:backdrop-blur-xs"
    >
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              {t('Спросить команду на Пхукете', 'Ask our Phuket team')}
            </h2>
            <p className="text-xs text-muted mt-1 leading-relaxed">
              {t(
                'Ответим на вопросы по районам, наличию и условиям. Для экстренной помощи звоните по местным номерам SOS.',
                'Ask about areas, availability or local arrangements. For urgent danger, call local emergency numbers first.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Закрыть', 'Close')}
            className="min-h-11 min-w-11 -mr-2 -mt-2 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-mist cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-2">
          <a
            href={buildAdminWhatsAppUrl(message)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btn} bg-brand text-white hover:bg-brand-hover`}
          >
            <span className="inline-flex items-center gap-2.5">
              <MessageCircle className="w-4 h-4" />
              <span>WhatsApp</span>
            </span>
            <span className="text-xs font-mono opacity-90">{ADMIN_WHATSAPP_DISPLAY}</span>
          </a>
          <a
            href={buildAdminTelegramUrl(message)}
            target="_blank"
            rel="noopener noreferrer"
            className={`${btn} border border-line bg-mist text-ink hover:border-brand hover:text-brand`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Send className="w-4 h-4 text-brand" />
              <span>Telegram</span>
            </span>
            <span className="text-xs text-muted">{t('Написать', 'Message')} →</span>
          </a>
          <a
            href={`tel:+${ADMIN_WHATSAPP_NUMBER}`}
            className={`${btn} border border-line bg-white text-ink hover:border-brand hover:text-brand`}
          >
            <span className="inline-flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-brand" />
              <span>{t('Позвонить', 'Call')}</span>
            </span>
            <span className="text-xs font-mono text-muted">{ADMIN_WHATSAPP_DISPLAY}</span>
          </a>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Shared header anatomy across all 5 marketplaces:
 * Title (H1) + informational location pin on the left,
 * compact Saved + Ask our Phuket team actions on the right.
 */
export default function MarketplacePageHeader({
  eyebrow,
  destinationLabel,
  title,
  description,
  backAction,
  saved,
  askTeam = true,
  actions,
}: {
  eyebrow?: React.ReactNode;
  destinationLabel?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  backAction?: { label: React.ReactNode; onClick: () => void };
  saved?: { active: boolean; count?: number; label?: string; onToggle: () => void };
  askTeam?: boolean | { message?: string; label?: string };
  actions?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [teamOpen, setTeamOpen] = useState(false);

  const locationNode = destinationLabel ?? eyebrow;
  const teamMessage =
    typeof askTeam === 'object' && askTeam.message
      ? askTeam.message
      : t('Здравствуйте. Подскажите, пожалуйста, по разделу на Пхукете.', 'Hello! I have a question about Phuket options.');
  const teamLabel =
    typeof askTeam === 'object' && askTeam.label
      ? askTeam.label
      : t('Команда на Пхукете', 'Ask our Phuket team');

  return (
    <header data-page-band="" className="space-y-2 bg-field py-4 sm:py-6">
      {backAction && (
        <div>
          <button
            type="button"
            onClick={backAction.onClick}
            className="min-h-11 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{backAction.label}</span>
          </button>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h1 className="text-section text-ink">
            {title}
          </h1>
          {locationNode && (
            <span className="inline-flex items-center gap-1 text-sm font-medium text-brand/80 whitespace-nowrap">
              <MapPin className="w-3.5 h-3.5 text-brand shrink-0" aria-hidden="true" />
              <span>{locationNode}</span>
            </span>
          )}
        </div>

        {(saved || askTeam || actions) && (
          <div className="flex items-center gap-2 shrink-0">
            {saved && (
              <button
                type="button"
                aria-pressed={saved.active}
                aria-label={saved.label || t('Только избранное', 'Saved')}
                onClick={saved.onToggle}
                className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                  saved.active
                    ? 'border-brand bg-brand-50 text-brand font-semibold'
                    : 'border-line bg-white text-ink hover:border-brand/50'
                }`}
              >
                <Heart
                  className="w-4 h-4 text-brand shrink-0"
                  fill={saved.active ? 'currentColor' : 'none'}
                  strokeWidth={1.75}
                />
                <span className="hidden sm:inline">
                  {saved.label || t('Избранное', 'Saved')}
                  {typeof saved.count === 'number' && saved.count > 0 ? ` (${saved.count})` : ''}
                </span>
              </button>
            )}
            {askTeam && (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-label={teamLabel}
                onClick={() => setTeamOpen(true)}
                className="min-h-11 min-w-11 inline-flex items-center justify-center gap-2 px-2.5 sm:px-3.5 rounded-full border border-line bg-white text-ink hover:border-brand/50 hover:text-brand text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Headphones className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
                <span className="hidden sm:inline">{teamLabel}</span>
              </button>
            )}
            {actions}
          </div>
        )}
      </div>

      {description && (
        <p className="text-sm text-muted leading-relaxed max-w-2xl">{description}</p>
      )}

      {askTeam && teamOpen && (
        <TeamContactDialog
          onClose={() => setTeamOpen(false)}
          message={teamMessage}
        />
      )}
    </header>
  );
}

export function TeamHelperStrip({
  title,
  description,
  buttonLabel,
  message,
  onAction,
  secondaryAction,
}: {
  title: React.ReactNode;
  description: React.ReactNode;
  buttonLabel?: string;
  message: string;
  onAction?: () => void;
  secondaryAction?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const ctaText = buttonLabel || t('Спросить команду на Пхукете', 'Ask our Phuket team');

  return (
    <aside className="rounded-card border border-line bg-mist/70 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="space-y-0.5 min-w-0">
        <strong className="block text-sm font-semibold text-ink">{title}</strong>
        <p className="text-xs sm:text-sm text-muted leading-relaxed">{description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {secondaryAction}
        <button
          type="button"
          onClick={() => (onAction ? onAction() : setOpen(true))}
          className="min-h-11 px-4 rounded-full border border-line bg-white hover:border-brand text-ink hover:text-brand text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Headphones className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
          <span>{ctaText}</span>
        </button>
      </div>
      {!onAction && open && (
        <TeamContactDialog
          onClose={() => setOpen(false)}
          message={message}
        />
      )}
    </aside>
  );
}

