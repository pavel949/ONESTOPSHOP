import { HomeRail } from './HomeRail';
import { niches } from '../domain/marketHubs';
import { CatalogState } from '../domain/catalogState';
import {
  publishedPrice,
  ratingIndex,
  recommendationShelf,
} from '../domain/catalogPresentation';
import { useCurrency } from '../currency';
import type { CatalogOffering, CharterListing, ReviewRecord } from '../types';
import { createContext, lazy, Suspense, useContext, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { hubs, type Hub, type Niche } from '../domain/marketHubs';

const Directory = lazy(() =>
  import('./BangGuide').then((m) => ({ default: m.BangGuide }))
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
        publishedPrice('priceAmount' in o ? o.priceAmount : o.pricePerDay) &&
        /^(https:\/\/|\/(?!\/))/.test(o.image)
    )
    .slice(0, 3);

  if (!home && !options.length) return null;
  const local = ctx.region === 'phuket';
  const sections = {
    homes: t('Комплексы', 'Residences'),
    dining: t('Рестораны', 'Dining'),
    flowers: t('Букеты', 'Flowers'),
  };

  return (
    <section data-discover="" className="my-5 text-left min-w-0 text-ink">
      <h2 className="text-section">
        {home
          ? section === 'homes'
            ? t('Жилые комплексы Пхукета', 'Residences in Phuket')
            : section === 'dining'
              ? t('Рестораны Пхукета', 'Dining in Phuket')
              : t('Цветы на Пхукете', 'Flowers in Phuket')
          : t('Посмотрите также', 'Explore other options')}
      </h2>
      {!home && (
        <p className="text-sm text-muted mt-1">
          {t(
            'Эти варианты показаны без ваших фильтров.',
            'These suggestions are outside your filters.'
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
                      'priceAmount' in o ? o.priceAmount : o.pricePerDay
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
              'Check availability for your dates separately.'
            )}
          </p>
        </>
      )}
      {home &&
        (local ? (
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
        ))}
    </section>
  );
}

/** Category cards shown only for a niche that has no approved, priced offer yet. No prices. */
const PHUKET_NICHE_SHOWCASE: Record<string, { image?: string; kickerRu: string; kickerEn: string; titleRu: string; titleEn: string }> = {
  yachts: { image: '/demo/p09.webp', kickerRu: 'Чалонг и Ао По', kickerEn: 'Chalong & Ao Po', titleRu: 'Яхты и катамараны', titleEn: 'Yachts & catamarans' },
  tours: { image: '/demo/c08.webp', kickerRu: 'Острова и природа', kickerEn: 'Islands & nature', titleRu: 'Экскурсии по Пхукету', titleEn: 'Tours & day trips' },
  restaurants: { image: '/bang/dining/catch-beach-club.webp', kickerRu: 'Банг-Тао и Раваи', kickerEn: 'Bang Tao & Rawai', titleRu: 'Рестораны и пляжные клубы', titleEn: 'Dining & beach clubs' },
  shows: { image: '/demo/c09.webp', kickerRu: 'Вечером', kickerEn: 'Evenings', titleRu: 'Шоу и билеты', titleEn: 'Shows & tickets' },
  transfers: { image: '/demo/c01.webp', kickerRu: 'Аэропорт HKT', kickerEn: 'HKT airport', titleRu: 'Трансферы', titleEn: 'Transfers' },
  'car-rental': { image: '/demo/p04.webp', kickerRu: 'Подача к отелю', kickerEn: 'Hotel delivery', titleRu: 'Авто и байки', titleEn: 'Cars & scooters' },
  'fast-track': { image: '/demo/c24.webp', kickerRu: 'Аэропорт HKT', kickerEn: 'HKT airport', titleRu: 'Fast Track', titleEn: 'Fast Track' },
  flowers: { image: '/bang/flowers/sensational-love.webp', kickerRu: 'Банг-Тао и остров', kickerEn: 'Bangtao & island-wide', titleRu: 'Цветы с доставкой', titleEn: 'Flower delivery' },
  cleaning: { image: '/demo/c03.webp', kickerRu: 'Дом и семья', kickerEn: 'Home & family', titleRu: 'Уборка и быт', titleEn: 'Home care' },
};

/** Vertical ids that already fill a home niche; a covered niche shows no category card. */
const NICHE_VERTICALS: Record<string, string[]> = {
  yachts: ['sea_programs'],
  tours: ['tours_excursions', 'wellness_nature'],
  restaurants: ['food_culture'],
  shows: ['shows_events'],
  transfers: ['arrival_concierge', 'transfer'],
  'car-rental': ['auto_rental'],
  'fast-track': ['fast_track'],
  flowers: ['flowers'],
  cleaning: ['property_care', 'cleaning'],
};

export function Suggestions({
  items,
  services,
  tours,
  search,
  only,
  reviews = [],
}: {
  items: Record<'homes' | 'services' | 'experiences', string[]>;
  services: CatalogOffering[];
  tours: CatalogOffering[];
  reviews?: ReviewRecord[];
  search: (group: 'services' | 'experiences', query: string) => void;
  only?: 'experiences' | 'services';
}) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const ctx = useContext(BrowseContext);
  const state = useContext(CatalogState);
  const ratings = useMemo(() => ratingIndex(reviews), [reviews]);
  if (!ctx) return null;

  const groups = only ? ([only] as const) : (['experiences', 'services'] as const);

  return (
    <>
      {groups.map((group) => {
        const experiences = group === 'experiences';
        const keys = experiences
          ? ['yachts', 'tours', 'restaurants', 'shows']
          : ['transfers', 'car-rental', 'fast-track', 'flowers', 'cleaning'];
        const rows = experiences ? tours : services;
        const { picks } = recommendationShelf(
          state === 'ready' ? rows : [],
          items[group],
          ctx.region
        );
        const categories =
          ctx.region === 'phuket'
            ? keys
                .map((k) => niches.find((n) => n[1] === k)!)
                .filter((n) => !picks.some((o) => (NICHE_VERTICALS[n[1]] || [n[5]]).includes(o.verticalId)))
            : [];

        return (
          <div key={group} className="empty:hidden min-w-0">
            <HomeRail
              id={group}
              title={
                experiences
                  ? t('Чем заняться на Пхукете', 'Things to do in Phuket')
                  : t('Услуги на Пхукете', 'Phuket services')
              }
              subtitle={
                experiences
                  ? t(
                      'Яхты и экскурсии, рестораны, шоу и спа',
                      'Yachts & tours, dining, shows & spa'
                    )
                  : t(
                      'Трансферы, авто и байки, быстрый проход в аэропорту, цветы, уборка',
                      'Transfers, cars & scooters, Fast Track, flowers, cleaning'
                    )
              }
              all={() => ctx.open(group)}
            >
              {picks.map((o) => (
                <button
                  type="button"
                  key={o.id}
                  data-offer-card=""
                  className="text-left flex flex-col cursor-pointer"
                  onClick={() => search(group, o.title)}
                >
                  <img
                    src={o.image}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                  <span className="p-3.5 flex flex-col gap-1 grow w-full">
                    <span className="text-xs font-medium text-muted">
                      {o.area}
                    </span>
                    <strong className="text-sm sm:text-base font-bold text-ink line-clamp-2 leading-snug">
                      {(lang === 'ru' && o.titleRu) || o.title}
                    </strong>
                    {(() => {
                      const r = ratings.get(`${experiences ? 'experience' : 'service'}:${o.id}`);
                      return r && r.count >= 2 ? (
                        <span className="text-xs font-semibold text-ink" data-offer-rating="">
                          ★ {r.avg.toFixed(1)}{' '}
                          <span className="font-normal text-muted">
                            ({t(`отзывов: ${r.count}`, `reviews: ${r.count}`)})
                          </span>
                        </span>
                      ) : null;
                    })()}
                    <span className="mt-auto pt-1.5 flex items-center justify-between gap-2 text-sm tabular-nums">
                      <span className="font-bold text-brand">
                        {t('от ', 'from ')}
                        {formatPrice(o.priceAmount)}
                      </span>
                      <span className="text-xs font-semibold text-brand">
                        {t('Смотреть', 'Explore')} →
                      </span>
                    </span>
                  </span>
                </button>
              ))}

              {categories.map((n) => {
                const showcase = PHUKET_NICHE_SHOWCASE[n[1]];
                const imgSrc = showcase?.image || '/demo/' + n[6] + '.webp';
                return (
                  <button
                    type="button"
                    key={n[1]}
                    className="text-left flex flex-col cursor-pointer"
                    onClick={() => ctx.open(n)}
                  >
                    <img src={imgSrc} loading="lazy" alt="" />
                    <span className="p-3.5 flex flex-col gap-1 grow w-full">
                      <span className="text-xs font-medium text-muted">
                        {showcase
                          ? t(showcase.kickerRu, showcase.kickerEn)
                          : t('Пхукет', 'Phuket')}
                      </span>
                      <strong className="text-sm sm:text-base font-bold text-ink line-clamp-2 leading-snug">
                        {showcase
                          ? t(showcase.titleRu, showcase.titleEn)
                          : t(n[2], n[3])}
                      </strong>
                      <span className="mt-auto pt-1.5 flex items-center justify-between gap-2 text-sm tabular-nums">
                        <span className="text-xs font-medium text-muted">
                          {t('Каталог раздела', 'Category catalog')}
                        </span>
                        <span className="text-xs font-semibold text-brand whitespace-nowrap">
                          {t('Открыть', 'Browse')} →
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </HomeRail>
          </div>
        );
      })}
    </>
  );
}
