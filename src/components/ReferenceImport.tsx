import { ProjectLinkAdmin } from './ProjectLinkAdmin';
import { SharedCalendarAdmin } from './SharedCalendarAdmin';
import { PrivateServiceSources } from './PrivateServiceSources';
import React, { useState } from 'react';
import { db } from '../firebase';
import {
  importReferences,
  references,
  referenceDevelopers,
} from '../services/referenceCatalog';
import { importInquiryReferences } from '../services/importInquiryReferences';
import { inquiryReferenceRecords } from '../domain/inquiryReferences';
import { useLanguage } from '../i18n';
export function ReferenceImport() {
  const { t } = useLanguage();
  const [progress, set] = useState<number | 'idle' | 'busy' | 'failed'>('idle');
  const [inquiryProgress, setInquiryProgress] = useState<Awaited<ReturnType<typeof importInquiryReferences>> | 'idle' | 'busy' | 'failed'>('idle');
  const inquiryRecords = inquiryReferenceRecords();
  return (
    <section className="p-4 bg-white border rounded-card space-y-3 mb-4">
      <PrivateServiceSources />
      <ProjectLinkAdmin />
      <SharedCalendarAdmin />
      <h2 className="font-semibold">
        {t('Справочник Пхукета', 'Phuket directory')} · {references.length} ·{' '}
        {t('Застройщики', 'Developers')} {referenceDevelopers.length}
      </h2>
      <p className="text-sm">
        {t(
          'Сохранить недостающие карточки в Firestore для работы команды. Существующие записи сохранятся. Витрины используют каталог из сборки.',
          'Add missing records to Firestore for staff. Existing records stay unchanged. Storefronts use the bundled directory.',
        )}
      </p>
      <button
        type="button"
        disabled={progress === 'busy'}
        className="rounded-ctl bg-brand text-white px-4 min-h-11"
        onClick={async () => {
          set('busy');
          try {
            set(await importReferences(db));
          } catch {
            set('failed');
          }
        }}
      >
        {progress === 'busy'
          ? t('Сохранение…', 'Saving…')
          : t('Добавить в Firestore', 'Add to Firestore')}
      </button>
      <p role="status">
        {typeof progress === 'number'
          ? t('Добавлено записей', 'Records added') + ' · ' + progress
          : progress === 'failed'
            ? t(
                'Ошибка импорта. Проверьте доступ, правила Firestore и соединение.',
                'Import failed. Check permissions, Firestore rules and connection.',
              )
            : ''}
      </p>
      <div className="border-t pt-3 space-y-2">
        <h3 className="font-semibold">{t('Карточки-запросы', 'Enquiry reference cards')} · {inquiryRecords.filter(r => r.section === 'services').length} + {inquiryRecords.filter(r => r.section === 'trips').length}</h3>
        <p className="text-sm">{t('Сохранить полные исходные карточки услуг и экскурсий: цены в батах, маршруты и категории. Это не бронируемые предложения и не привязка к поставщику. Правки витрины сохраняются отдельно; витрина пока использует исходный каталог.', 'Store complete original service and trip cards: THB prices, routes and categories. These are not bookable listings or supplier assignments. Storefront edits remain separate; the storefront still uses the bundled directory.')}</p>
        <button type="button" disabled={inquiryProgress === 'busy'} className="rounded-ctl bg-brand text-white px-4 min-h-11"
          onClick={async () => {
            setInquiryProgress('busy');
            try { setInquiryProgress(await importInquiryReferences()); }
            catch { setInquiryProgress('failed'); }
          }}>
          {inquiryProgress === 'busy' ? t('Сохранение…', 'Saving…') : t('Сохранить и сверить карточки-запросы', 'Store and verify enquiry references')}
        </button>
        <p role="status" className="text-sm">
          {typeof inquiryProgress === 'object'
            ? t('Добавлено', 'Added') + ' · ' + inquiryProgress.created + ' / ' + t('Уже совпадают', 'Already match') + ' · ' + inquiryProgress.existing + ' / ' + t('Проверено', 'Verified') + ' · ' + inquiryProgress.verified +
              (inquiryProgress.conflicts.length ? ' / ' + t('Не изменены: требуют сверки', 'Preserved: need review') + ' · ' + inquiryProgress.conflicts.join(', ') : '')
            : inquiryProgress === 'failed' ? t('Сверка не завершена. Проверьте доступ и повторите; исходные записи не перезаписываются.', 'Verification incomplete. Check access and retry; existing records are never overwritten.') : ''}
        </p>
      </div>
    </section>
  );
}
