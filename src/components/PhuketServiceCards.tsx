import { Heart } from 'lucide-react';
import { useState } from 'react';
import type { LocalService } from '../domain/phuketReferences';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { CategoryArt } from './CategoryArt';
import { photoFor } from '../data/photos';
import { useShelf } from './Shelf';
export function PhuketServiceCards({
  rows,
  ask,
  ids,
  toggle,
}: {
  rows: LocalService[];
  ask: (title: string, id: string) => void;
  ids: string[];
  toggle: (id: string) => void;
}) {
  const { lang, t } = useLanguage(),
    shelf = useShelf();
  const { formatPrice, currency, ratesPerUsd } = useCurrency();
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="space-y-3" data-phuket-directory>
      <h2 className="text-lg font-semibold">
        {t('Услуги на Пхукете по заявке', 'Phuket services by request')} ·{' '}
        {rows.length}
      </h2>
      <p className="text-sm text-stone-600">
        {t(
          'Цены указаны для ориентира по данным на 13 декабря 2026 года. Фото иллюстративные. Уточните стоимость и свободное время перед заказом.',
          'Reference prices as of 13 Dec 2026. Our team checks availability and terms before you order. Illustrative photos.',
        )}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(all ? rows : rows.slice(0, 4)).map((row) => {
          const title = t(row.ru, row.en);
          const saved = ids.includes(row.id);
          const leaf = row.path[2];
          const caption = shelf.find('services', 2, leaf) ?? leaf;
          return (
            <article
              className="flex flex-col rounded-2xl border border-stone-200 shadow-sm bg-white p-4 gap-3"
              key={row.id}
              data-service-reference={row.id}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-teal-900">
                <span className="flex items-center gap-3">
                  <span className="block w-20 shrink-0 [&>span]:mb-0">
                    <CategoryArt
                      id={photoFor(row.leaf, row.path[1].id)}
                    />
                  </span>
                  {lang === 'ru' ? caption.ru : caption.en}
                </span>
                <button
                  type="button"
                  aria-pressed={saved}
                  aria-label={t('В избранное', 'Save') + ' · ' + title}
                  onClick={() => toggle(row.id)}
                  className="grid min-h-11 min-w-11 place-items-center bg-stone-50 rounded-full hover:bg-teal-50"
                >
                  <Heart size={20} fill={saved ? 'currentColor' : 'none'} />
                </button>
              </div>
              <h3 className="text-lg leading-snug font-semibold tracking-tight">
                {title}
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed grow">
                {t(row.detailRu, row.detailEn)}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100">
                <span className="text-base font-semibold">
                  {row.price ? (
                    <>
                      {t('От ', 'From ')}
                      {row.price.toLocaleString(
                        lang === 'ru' ? 'ru-RU' : 'en-US',
                      )}{' '}
                      ฿{' '}
                      {currency !== 'THB' && ratesPerUsd.THB > 0 && (
                        <small className="text-stone-500 font-normal">
                          ≈ {formatPrice(row.price / ratesPerUsd.THB)}
                        </small>
                      )}
                    </>
                  ) : (
                    t('По запросу', 'Quote on request')
                  )}
                </span>
                <button
                  type="button"
                  className="bg-teal-900 hover:bg-teal-800 px-4 text-white min-h-11 rounded-xl font-semibold text-sm"
                  onClick={() => ask(title, row.id)}
                >
                  {t('Уточнить условия', 'Check terms')}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {rows.length > 4 && (
        <button
          type="button"
          className="w-full min-h-11 underline"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all
            ? t('Свернуть', 'Show less')
            : t('Все предложения', 'Show all') + ' · ' + rows.length}
        </button>
      )}
    </section>
  );
}
