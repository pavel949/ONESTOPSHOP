import React from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../i18n';

export const STORAGE_NOTICE_KEY = 'myuno_storage_notice_v1';

interface StorageNoticeProps {
  visible: boolean;
  onDismiss: () => void;
  hasBottomNav: boolean;
}

/**
 * Slim, single-line dismissible local-storage notice positioned cleanly
 * above the fixed 5-tab mobile bottom navigation bar.
 * Reflects actual browser storage usage (no advertising cookies/trackers).
 */
export const StorageNotice: React.FC<StorageNoticeProps> = ({
  visible,
  onDismiss,
  hasBottomNav,
}) => {
  const { t } = useLanguage();
  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label={t('Уведомление о хранилище', 'Storage notice')}
      className={`storage-notice sm:hidden fixed inset-x-3 z-30 flex items-center justify-between gap-2 rounded-card bg-navy-surface px-3.5 py-2 text-navy-ink shadow-raised ${
        hasBottomNav
          ? 'bottom-[calc(68px+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(12px+env(safe-area-inset-bottom))]'
      }`}
    >
      <span className="truncate text-xs font-medium text-navy-muted">
        {t(
          'Сохраняем язык, валюту и заявки.',
          'Storage keeps myUNO working.'
        )}
      </span>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onDismiss}
          className="min-h-8 rounded-full bg-white px-3 text-xs font-semibold text-navy-surface cursor-pointer"
        >
          {t('Понятно', 'Accept')}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('Закрыть уведомление', 'Dismiss storage notice')}
          className="grid size-8 place-items-center rounded-full text-navy-muted hover:text-white cursor-pointer"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
