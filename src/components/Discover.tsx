import {areaLabel} from '../domain/areaNames';
import { HomeRail } from './HomeRail';
import { prioritizePhuketDemand, demandNicheForVertical } from '../domain/phuketDemand';
import { CardImage } from './CardImage';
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
                className="flex lg:flex-col text-left overflow-hidden rounded-ctl border bg-white"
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
                  <span className="block text-brand">
                    {areaLabel(o.area,t)} · {t('от ', 'from ')}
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
                  className="min-h-11 px-3 text-xs font-semibold rounded-full bg-wash aria-pressed:bg-brand-hover aria-pressed:text-white"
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
                  className="aspect-square object-cover rounded-card mb-2"
                />
                {t(h.ru, h.en)}
              </button>
            ))}
          </div>
        ))}
    </section>
  );
}

/** Category cards shown only for a niche that has no approved, priced offer yet. */
const PHUKET_NICHE_SHOWCASE: Record<string, { image?: string; kickerRu: string; kickerEn: string; pillRu: string; pillEn: string; titleRu: string; titleEn: string }> = {
  events: { image: '/demo/c09.webp', kickerRu: 'Сегодня и в выходные', kickerEn: 'Today & this weekend', pillRu: 'Афиша', pillEn: 'Events', titleRu: 'Афиша событий', titleEn: 'Events' },
  yachts: { image: '/demo/p09.webp', kickerRu: 'Чалонг и Ао По', kickerEn: 'Chalong & Ao Po', pillRu: 'Чартер', pillEn: 'Charter', titleRu: 'Яхты и катамараны', titleEn: 'Yachts & catamarans' },
  tours: { image: '/demo/c08.webp', kickerRu: 'Острова и природа', kickerEn: 'Islands & nature', pillRu: 'Экскурсия', pillEn: 'Tour', titleRu: 'Экскурсии', titleEn: 'Tours' },
  restaurants: { image: '/bang/dining/catch-beach-club.webp', kickerRu: 'Бангтао и Раваи', kickerEn: 'Bang Tao & Rawai', pillRu: 'Гастрономия', pillEn: 'Dining', titleRu: 'Рестораны и гастрономия', titleEn: 'Restaurants & dining' },
  shows: { image: '/demo/c09.webp', kickerRu: 'Вечером', kickerEn: 'Evenings', pillRu: 'Билеты', pillEn: 'Tickets', titleRu: 'Шоу и билеты', titleEn: 'Shows & tickets' },
  wellness: { image: '/demo/c08.webp', kickerRu: 'Спа, гольф и отдых', kickerEn: 'Spa, golf & leisure', pillRu: 'Велнес', pillEn: 'Wellness', titleRu: 'Спа, велнес и отдых', titleEn: 'Spa, wellness & leisure' },
  transfers: { image: '/demo/c01.webp', kickerRu: 'Аэропорт HKT', kickerEn: 'HKT airport', pillRu: 'Трансфер', pillEn: 'Transfer', titleRu: 'Трансферы', titleEn: 'Transfers' },
  'car-rental': { image: '/demo/p04.webp', kickerRu: 'Подача к отелю', kickerEn: 'Hotel delivery', pillRu: 'Аренда', pillEn: 'Rental', titleRu: 'Авто и байки', titleEn: 'Cars & bikes' },
  'fast-track': { image: '/demo/c24.webp', kickerRu: 'Аэропорт HKT', kickerEn: 'HKT airport', pillRu: 'Аэропорт', pillEn: 'Airport', titleRu: 'Fast Track', titleEn: 'Fast Track' },
  flowers: { image: '/bang/flowers/sensational-love.webp', kickerRu: 'Бангтао и остров', kickerEn: 'Bang Tao & island-wide', pillRu: 'Доставка', pillEn: 'Delivery', titleRu: 'Цветы', titleEn: 'Flowers' },
  cleaning: { image: '/demo/c03.webp', kickerRu: 'Дом и семья', kickerEn: 'Home & family', pillRu: 'Дом', pillEn: 'Home', titleRu: 'Уборка и быт', titleEn: 'Home care' },
};

function offerMetaPill(o: CatalogOffering, t: (ru: string, en: string) => string): string {
  const verticalLabels: Record<string, [string, string]> = {
    sea_programs: ['Чартер', 'Charter'],
    tours_excursions: ['Экскурсия', 'Tour'],
    wellness_nature: ['Природа', 'Nature'],
    food_culture: ['Гастрономия', 'Dining'],
    shows_events: ['Событие', 'Event'],
    family: ['Семья', 'Family'],
    arrival_concierge: ['Трансфер', 'Transfer'],
    transfer: ['Трансфер', 'Transfer'],
    auto_rental: ['Транспорт', 'Rental'],
    fast_track: ['Аэропорт', 'Airport'],
    flowers: ['Доставка', 'Delivery'],
    property_care: ['Сервис', 'Home care'],
    cleaning: ['Уборка', 'Cleaning'],
  };
  const label = verticalLabels[o.verticalId];
  const cat = label ? t(label[0], label[1]) : t('Предложение', 'Offer');
  const duration = (o as CatalogOffering & { duration?: string; durationHours?: number }).durationHours;
  if (duration && duration > 0) {
    return `${cat} · ${duration} ${t('ч', 'hrs')}`;
  }
  const text = `${o.title} ${o.description || ''}`.toLowerCase();
  if (/full[- ]day|весь день|целый день/.test(text)) return `${cat} · ${t('Весь день', 'Full day')}`;
  if (/half[- ]day|полдня/.test(text)) return `${cat} · ${t('Полдня', 'Half day')}`;
  return cat;
}

/** Vertical ids that already fill a home niche; a covered niche shows no category card. */
const NICHE_VERTICALS: Record<string, string[]> = {
  events: ['events'],
  yachts: ['sea_programs'],
  tours: ['tours_excursions'],
  restaurants: ['restaurants', 'food_culture'],
  shows: ['shows_events'],
  wellness: ['wellness_nature', 'golf', 'diving', 'nature'],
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
  demandOrder = false,
  reviews = [],
}: {
  items: Record<'homes' | 'services' | 'experiences', string[]>;
  services: CatalogOffering[];
  tours: CatalogOffering[];
  reviews?: ReviewRecord[];
  search: (group: 'services' | 'experiences', query: string) => void;
  only?: 'experiences' | 'services';
  demandOrder?: boolean;
}) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const ctx = useContext(BrowseContext);
  const state = useContext(CatalogState);
  const ratings = useMemo(() => ratingIndex(reviews), [reviews]);
  if (!ctx) return null;

  const groups = prioritizePhuketDemand(demandOrder && ctx.region === 'phuket', only ? ([only] as const) : (['experiences', 'services'] as const), group=>group);

  return (
    <>
      {groups.map((group) => {
        const experiences = group === 'experiences';
        const keys = experiences
          ? ['events', 'tours', 'yachts', 'restaurants', 'shows', 'wellness']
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
                  ? t('Впечатления', 'Experiences')
                  : t('Услуги', 'Services')
              }
              subtitle={
                experiences
                  ? t(
                      'Афиша событий, экскурсии, яхты, рестораны, шоу и спа. Наличие подтвердим по вашей дате.',
                      'Events, tours, yachts, restaurants, shows and spa. We confirm availability for your date.'
                    )
                  : t(
                      'Трансферы, авто и байки, Fast Track в аэропорту, цветы и уборка.',
                      'Transfers, cars & bikes, airport Fast Track, flowers and cleaning.'
                    )
              }
              all={() => ctx.open(group)}
            >
              {prioritizePhuketDemand(demandOrder && ctx.region === 'phuket', [
                ...picks.map((o) => ({ niche:demandNicheForVertical(o.verticalId), node:(
                <button
                  type="button"
                  key={o.id}
                  data-offer-card=""
                  className="text-left flex flex-col h-full cursor-pointer"
                  onClick={() => search(group, o.title)}
                >
                  <CardImage
                    src={o.image}
                    alt={(lang === 'ru' && o.titleRu) || o.title}
                    referrerPolicy="no-referrer"
                    overlay={
                      <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
                        {offerMetaPill(o, t)}
                      </span>
                    }
                  />
                  <span className="p-4 flex flex-col gap-2 grow w-full">
                    <span className="space-y-1">
                      <strong className="block text-base font-semibold text-ink line-clamp-2 leading-snug">
                        {(lang === 'ru' && o.titleRu) || o.title}
                      </strong>
                      <span className="block text-sm text-muted truncate">
                        {areaLabel(o.area,t)}
                      </span>
                      {(() => {
                        const r = ratings.get(`${experiences ? 'experience' : 'service'}:${o.id}`);
                        return r && r.count >= 2 ? (
                          <span className="block text-xs font-semibold text-ink" data-offer-rating="">
                            ★ {r.avg.toFixed(1)}{' '}
                            <span className="font-normal text-muted">
                              ({t(`отзывов: ${r.count}`, `reviews: ${r.count}`)})
                            </span>
                          </span>
                        ) : null;
                      })()}
                    </span>
                    <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
                      <span className="font-bold text-brand">
                        {t('От ', 'From ')}
                        {formatPrice(o.priceAmount)}
                      </span>
                      <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">
                        {experiences ? t('Подробнее', 'View experience') : t('Смотреть', 'Explore')} →
                      </span>
                    </span>
                  </span>
                </button>
              )})),

              ...categories.map((n) => {
                const showcase = PHUKET_NICHE_SHOWCASE[n[1]];
                const imgSrc = showcase?.image || '/demo/' + n[6] + '.webp';
                return {niche:n[1],node:(
                  <button
                    type="button"
                    key={n[1]}
                    className="text-left flex flex-col h-full cursor-pointer"
                    onClick={() => ctx.open(n)}
                  >
                    <CardImage
                      src={imgSrc}
                      alt={showcase ? t(showcase.titleRu, showcase.titleEn) : t(n[2], n[3])}
                      overlay={
                        showcase ? (
                          <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
                            {t(showcase.pillRu, showcase.pillEn)}
                          </span>
                        ) : undefined
                      }
                    />
                    <span className="p-4 flex flex-col gap-2 grow w-full">
                      <span className="space-y-1">
                        <strong className="block text-base font-semibold text-ink line-clamp-2 leading-snug">
                          {showcase
                            ? t(showcase.titleRu, showcase.titleEn)
                            : t(n[2], n[3])}
                        </strong>
                        <span className="block text-sm text-muted">
                          {showcase
                            ? t(showcase.kickerRu, showcase.kickerEn)
                            : t('Пхукет', 'Phuket')}
                        </span>
                      </span>
                      <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
                        <span className="text-xs font-medium text-muted">
                          {t('Каталог раздела', 'Category catalog')}
                        </span>
                        <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">
                          {t('Открыть', 'Browse')} →
                        </span>
                      </span>
                    </span>
                  </button>
                )};
              }),
              ], row=>row.niche).map(row=>row.node)}
            </HomeRail>
          </div>
        );
      })}
    </>
  );
}
