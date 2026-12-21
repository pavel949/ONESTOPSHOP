import React, { useState } from 'react';
import type { KycDocument } from '../types';
import { useLanguage } from '../i18n';

export type KycReviewAction = (
  uid: string,
  id: string,
  version: string,
  method: 'original' | 'attachment' | 'reject',
  notes?: string,
) => Promise<void>;

export function KycReview({
  uid,
  document,
  review,
}: {
  uid: string;
  document: KycDocument;
  review: KycReviewAction;
}) {
  const { t } = useLanguage();
  const [method, choose] = useState<'original' | 'attachment' | ''>('');
  const [notes, edit] = useState('');
  const [busy, lock] = useState(false);
  const [error, show] = useState(false);
  const [confirmed, check] = useState(false);
  const [submitted, done] = useState(false);
  const stamp = document.updatedAt;
  if (!stamp)
    return (
      <p role="alert">
        {t('Обновите страницу перед проверкой.', 'Refresh before reviewing.')}
      </p>
    );
  if (submitted)
    return <p role="status">{t('Решение сохранено.', 'Decision saved.')}</p>;
  const save = async (decision: 'original' | 'attachment' | 'reject') => {
    if (busy || (decision === 'reject' ? !notes.trim() : !confirmed)) return;
    lock(true);
    show(false);
    try {
      await review(
        uid,
        document.id,
        stamp.seconds + ':' + stamp.nanoseconds,
        decision,
        notes.trim(),
      );
      done(true);
    } catch {
      show(true);
    } finally {
      lock(false);
    }
  };
  return (
    <fieldset className="space-y-2 border-t pt-2 min-w-0" disabled={busy}>
      <legend>
        {t('Ручная проверка документа', 'Manual document review')}
      </legend>
      <label className="block">
        {t('Способ проверки', 'Review method')}
        <select
          className="block w-full rounded-ctl p-2 min-h-11 bg-white"
          value={method}
          onChange={(e) => {
            choose(e.target.value as typeof method);
            check(false);
          }}
        >
          <option value="">{t('Выберите способ', 'Choose a method')}</option>
          {document.downloadUrl && document.storagePath && (
            <option value="attachment">
              {t('Проверка файла', 'Uploaded file')}
            </option>
          )}
          <option value="original">
            {t('Оригинал при личной встрече', 'Original seen in person')}
          </option>
        </select>
      </label>
      {method && (
        <label className="flex gap-2 items-start">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => check(e.target.checked)}
          />
          {method === 'original'
            ? t(
                'Я лично проверил оригинал и сверил данные с профилем.',
                'I inspected the original in person and matched it to the profile.',
              )
            : t(
                'Я открыл файл, проверил документ и сверил данные с профилем.',
                'I opened and checked the document and matched it to the profile.',
              )}
        </label>
      )}
      <button
        type="button"
        disabled={!method || !confirmed || Boolean(notes.trim())}
        onClick={() => method && save(method)}
        className="min-h-11 px-3 rounded-ctl bg-brand text-white disabled:opacity-50"
      >
        {t('Подтвердить KYC', 'Verify Document')}
      </button>
      <label className="block">
        {t(
          'Если документ нужно исправить, укажите причину',
          'For a revision, provide a reason',
        )}
        <input
          className="block w-full rounded-ctl p-2 min-h-11 bg-white"
          maxLength={500}
          value={notes}
          placeholder={t('Причина доработки', 'Revision reason')}
          onChange={(e) => {
            edit(e.target.value);
            check(false);
          }}
        />
      </label>
      <button
        type="button"
        disabled={!notes.trim()}
        className="min-h-11 px-3 rounded-ctl border text-danger disabled:opacity-50"
        onClick={() => save('reject')}
      >
        {t('На доработку', 'Request Revision')}
      </button>
      {error && (
        <p role="alert">
          {t(
            'Решение не подтверждено. Обновите страницу и проверьте документ перед повторной попыткой.',
            'Decision not confirmed. Refresh and review the document before trying again.',
          )}
        </p>
      )}
    </fieldset>
  );
}
