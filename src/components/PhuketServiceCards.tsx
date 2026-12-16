import {LocalCollections} from './LocalCollections'
import { Heart } from 'lucide-react';

import type { LocalService } from '../domain/phuketReferences';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { CategoryArt } from './CategoryArt';
import { photoFor } from '../data/photos';
import { useShelf } from './Shelf';
export function PhuketServiceCards({
  rows,total,discovery,
  ask,
  ids,
  toggle,
}: {
  rows: LocalService[];
  total:number; discovery?:boolean;
  ask: (title: string, id: string) => void;
  ids: string[];
  toggle: (id: string) => void;
}) {
  const { lang, t } = useLanguage(),
    shelf = useShelf();
  const { formatPrice, currency, ratesPerUsd } = useCurrency();

  if (!rows.length) return null;
  return (
    <section className="space-y-3" data-phuket-directory>
      <h2 className="text-lg font-semibold">
        {t('Подбор через консьержа', 'Concierge requests')} ·{' '}
        {total}
      </h2>
      <p className="text-sm text-stone-600">
        {t(
          'Цены указаны для ориентира по данным на 13 декабря 2026 года. Фото иллюстративные. Команда на Пхукете уточнит цену и время у исполнителя.',
          'Reference prices as of 13 Dec 2026. Our Phuket team checks availability and terms before you order. Illustrative photos.',
        )}
      </p>
      <LocalCollections rows={rows} group={discovery?row=>{
        const root=row.path[0].id
        if(['travel','cars','bikes'].includes(root))return t('По прилёте и в дороге','Arrivals and transport')
        if(['law','visas','business'].includes(root))return t('Документы и бизнес','Documents and business')
        if(root==='flowers')return t('Цветы и подарки','Flowers and gifts')
        return t('Для дома и семьи','Home and family')
      }:undefined} render={(row) => {
          const title = t(row.ru, row.en);
          const saved = ids.includes(row.id);
          const leaf = row.path[2];
          const caption = shelf.find('services', 2, leaf) ?? leaf;
          return (
            <article
              className="flex flex-col rounded-2xl border border-line bg-white p-4 gap-3"
              key={row.id}
              data-offer-card="" data-service-reference={row.id}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-teal-900">
                <span className="flex items-center gap-3">
                  <span className="offer-cover">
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
                  data-offer-action="" aria-label={t('Уточнить условия','Check terms')+' · '+title}
                  className="bg-brand hover:bg-brand-hover px-4 text-white min-h-11 rounded-xl font-semibold text-sm"
                  onClick={() => ask(title, row.id)}
                >
                  {t('Уточнить условия', 'Check terms')}
                </button>
              </div>
            </article>
          );
        }}/>
    </section>
  );
}
