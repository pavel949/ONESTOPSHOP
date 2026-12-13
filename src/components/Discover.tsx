import {CatalogState} from '../domain/catalogState';
import {publishedPrice,recommendationShelf} from '../domain/catalogPresentation';
import { useCurrency } from '../currency';
import type { CatalogOffering, CharterListing } from '../types';
import { createContext, lazy, Suspense, useContext, useState } from 'react';
import { useLanguage } from '../i18n';
import { hubs, type Hub, type Niche } from '../domain/marketHubs';
const Directory = lazy(() =>
  import('./BangGuide').then((m) => ({ default: m.BangGuide })),
);
type Section = 'homes' | 'dining' | 'flowers';
export const BrowseContext = createContext<{
  region: string;
  open: (entry: Hub | Niche) => void;
} | null>(null);

type Related = { listing: CatalogOffering | CharterListing; open: () => void };
export function Discover({
  initial = 'homes',
  home = false,
  related = [],
}: {
  initial?: Section;
  home?: boolean;
  related?: Related[];
}) {
  const { formatPrice } = useCurrency();
  const ctx = useContext(BrowseContext);
  const { t, lang } = useLanguage();
  const [section, choose] = useState(initial);
  if (!ctx) return null;
  const options = related
    .filter(
      ({ listing: o }) =>
        o.destinationId === ctx.region &&
        o.approvalStatus === 'approved' &&
        publishedPrice('priceAmount' in o?o.priceAmount:o.pricePerDay) &&
        /^(https:\/\/|\/(?!\/))/.test(o.image),
    )
    .slice(0, 3);
  const local = ctx.region === 'phuket';
  const sections = {
    homes: t('Комплексы', 'Residences'),
    dining: t('Рестораны', 'Dining'),
    flowers: t('Букеты', 'Flowers'),
  };
  return (
    <section data-discover="" className="my-5 text-left min-w-0 text-ink">
      <h2 className="font-semibold text-lg tracking-tight">
        {home
          ? section==='homes'?t('Жилые комплексы Пхукета','Residences in Phuket'):section==='dining'?t('Рестораны Пхукета','Dining in Phuket'):t('Цветы на Пхукете','Flowers in Phuket')
          : t('Посмотрите также', 'Explore other options')}
      </h2>
      {!home && (
        <p className="text-sm text-muted mt-1">
          {t(
            'Эти варианты показаны без ваших фильтров.',
            'These suggestions are outside your filters.',
          )}
        </p>
      )}
      {options.length > 0 && (
        <>
          <div className="grid gap-2 my-3 lg:grid-cols-3">
            {options.map(({ listing: o, open }) => (
              <button
                type="button"
                key={o.id}
                onClick={open}
                className="flex lg:flex-col text-left overflow-hidden rounded-xl border bg-white"
              >
                <img
                  src={o.image}
                  alt=""
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-24 h-24 lg:w-full lg:h-40 object-cover shrink-0"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
                <span className="p-3 text-sm break-words min-w-0">
                  <strong>{(lang === 'ru' && o.titleRu) || o.title}</strong>
                  <span className="block text-teal-800">
                    {o.area} · {t('от ', 'from ')}
                    {formatPrice(
                      'priceAmount' in o ? o.priceAmount : o.pricePerDay,
                    )}
                  </span>
                  {t('Выбрать дату', 'Choose date')} →
                </span>
              </button>
            ))}
          </div>
          <p className="text-sm mb-4">
            {t(
              'Доступность на ваши даты нужно проверить отдельно.',
              'Check availability for your dates separately.',
            )}
          </p>
        </>
      )}
      {local ? (
        <>
          <div className="flex gap-1 flex-wrap my-2">
            {(Object.keys(sections) as Section[]).map((id) => (
              <button
                type="button"
                key={id}
                aria-pressed={section === id}
                onClick={() => choose(id)}
                className="min-h-11 px-3 text-xs font-semibold rounded-full bg-stone-100 aria-pressed:bg-teal-800 aria-pressed:text-white"
              >
                {sections[id]}
              </button>
            ))}
          </div>
          <Suspense
            fallback={
              <p role="status">
                {t('Загружаем подборку…', 'Loading suggestions…')}
              </p>
            }
          >
            <Directory
              key={section}
              section={section}
              destinationId={ctx.region}
              compact
            />
          </Suspense>
        </>
      ) : (
        <div className="grid grid-cols-3 gap-2 my-3">
          {hubs.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => ctx.open(h.id)}
              className="text-xs break-words"
            >
              <img
                src={'/demo/' + h.photo + '.webp'}
                alt=""
                className="aspect-square object-cover rounded-xl mb-2"
              />
              {t(h.ru, h.en)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function Suggestions({
  items,
  services,
  tours,
  search,
}: {
  items: Record<'homes' | 'services' | 'experiences', string[]>;
  services: CatalogOffering[];
  tours: CatalogOffering[];
  search: (group: 'services' | 'experiences', query: string) => void;
}) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const ctx=useContext(BrowseContext);
  const state=useContext(CatalogState);
  if(state!=='ready'||!ctx)return null;
  const {picks,interests}=recommendationShelf([...services,...tours],[...items.services,...items.experiences],ctx.region);
  if (!picks.length) return null;
  return (
    <section className="mt-6">
      <h2 className="text-lg font-semibold mb-3">
        {interests.has(picks[0].verticalId)
          ? t('По вашим интересам', 'Based on your interests')
          : t('Рекомендуем', 'Recommended for you')}
      </h2>
      <div className="grid grid-flow-col auto-cols-[88%] overflow-x-auto snap-x gap-3 sm:grid-flow-row sm:grid-cols-3">
        {picks.map((o) => (
          <button
            type="button"
            key={o.id}
            data-offer-card=""
            className="snap-start relative flex flex-col border rounded-2xl border-line text-left overflow-hidden hover:border-teal-700"
            onClick={() =>
              search(services.includes(o) ? 'services' : 'experiences', o.title)
            }
          >
            <img
              src={o.image}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
              className="w-full aspect-[2.35/1] sm:aspect-[1.8/1] object-cover"
            />
            <span className="block p-3">
              <strong>{(lang === 'ru' && o.titleRu) || o.title}</strong>
              <span className="absolute top-3 left-3 rounded-lg bg-white px-3 py-1.5 text-sm font-bold tabular-nums text-brand">
                {t('от ', 'from ')}{formatPrice(o.priceAmount)}
              </span>
              <span className="mt-1 block text-sm text-muted">{o.area}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
