import React from 'react';
import { useLanguage } from '../i18n';
import type { listingSteps } from '../domain/listingSteps87';

export function ListingSteps({
  steps,
}: {
  steps: ReturnType<typeof listingSteps>;
}) {
  const { t } = useLanguage();
  const missing = steps.filter((s) => !s.done);
  return (
    <section className="rounded-xl bg-teal-50 px-3 py-2 text-sm text-teal-950">
      <p role="status" className="font-semibold">
        {t('Заполнено', 'Completed')} · {steps.length - missing.length} /{' '}
        {steps.length}
      </p>
      {missing.length ? (
        <>
          <p>
            {t(
              'Нажмите на поле, чтобы его заполнить.',
              'Choose a field to complete it.',
            )}
          </p>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {missing.map((s) => (
              <button
                type="button"
                key={s.id}
                className="rounded-lg bg-white px-2 min-h-11 border border-teal-800/30 text-left focus-visible:ring-2 focus-visible:ring-teal-900"
                onClick={(event) => {
                  const field = event.currentTarget.form?.querySelector(
                    '#' + s.target,
                  ) as HTMLElement | null;
                  field?.focus({ preventScroll: true });
                  field?.scrollIntoView({ block: 'center' });
                }}
              >
                {t(s.ru, s.en)}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p>
          {t(
            'Проверьте цену и откройте предпросмотр.',
            'Check the price, then preview your listing.',
          )}
        </p>
      )}
    </section>
  );
}
