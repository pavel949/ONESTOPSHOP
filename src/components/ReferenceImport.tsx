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
import { useLanguage } from '../i18n';
export function ReferenceImport() {
  const { t } = useLanguage();
  const [progress, set] = useState<number | 'idle' | 'busy' | 'failed'>('idle');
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
    </section>
  );
}
