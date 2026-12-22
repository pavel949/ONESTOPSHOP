import { useState, type ComponentProps } from 'react';
import { useLanguage } from '../i18n';
import { SearchAssistance } from './SearchAssistance';

type Props = Pick<
  ComponentProps<typeof SearchAssistance>,
  'key' | 'destinationId' | 'authenticated' | 'login' | 'send'
> & {
  destination: string;
  offers: { id: string; title?: string; kind: string }[];
};

export function TripRequest({ offers, destination, ...props }: Props) {
  const { t } = useLanguage();
  const [ids, select] = useState<string[]>([]);
  const choices = offers.filter((o) => o.title);
  const criteria = choices
    .filter((o) => ids.includes(o.kind + ':' + o.id))
    .map((o) => o.title!.slice(0, 120));
  return (
    <div className="space-y-4">
      <section className="rounded-card bg-white border border-line p-5 space-y-3">
        <h3 className="text-xl font-bold">
          {t('План поездки', 'Trip plan')} · {destination}
        </h3>
        <p className="text-muted">
          {t(
            'Сохраните услуги и впечатления с помощью сердечка. Здесь можно выбрать до трёх предложений и уточнить условия одним запросом.',
            'Save services and experiences with the heart. Choose up to three here to ask about them together.',
          )}
        </p>
        {!!choices.length && (
          <fieldset className="divide-y divide-line">
            <legend className="font-semibold">
              {t('Из избранного', 'From saved offers')} · {criteria.length}/3
            </legend>
            {choices.map((o) => {
              const key = o.kind + ':' + o.id;
              const on = ids.includes(key);
              return (
                <label
                  key={key}
                  className="flex items-center gap-3 min-h-12 py-2 break-words"
                >
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-brand"
                    checked={on}
                    disabled={!on && criteria.length >= 3}
                    onChange={() =>
                      select((prev) =>
                        on ? prev.filter((id) => id !== key) : [...prev, key],
                      )
                    }
                  />
                  <span className="min-w-0">{o.title}</span>
                </label>
              );
            })}
          </fieldset>
        )}
      </section>
      <SearchAssistance
        {...props}
        topic={t('План поездки', 'Trip plan') + ' · ' + destination}
        criteria={criteria}
        type="booking_inquiry"
      />
    </div>
  );
}
