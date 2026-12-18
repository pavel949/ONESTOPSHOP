import { HomeRail } from './HomeRail';
import { niches } from '../domain/marketHubs';
import { CatalogState } from '../domain/catalogState';
import {
  publishedPrice,
  recommendationShelf,
} from '../domain/catalogPresentation';
import { useCurrency } from '../currency';
import type { CatalogOffering, CharterListing } from '../types';
import { createContext, lazy, Suspense, useContext, useState } from 'react';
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

const PHUKET_NICHE_SHOWCASE: Record<
  string,
  {
    image?: string;
    kickerRu: string;
    kickerEn: string;
    titleRu: string;
    titleEn: string;
    priceRu: string;
    priceEn: string;
    ctaRu: string;
    ctaEn: string;
  }
> = {
  yachts: {
    image: '/demo/p09.webp',
    kickerRu: 'Яхты и катамараны · Чалонг и Ао По',
    kickerEn: 'Yachts & catamarans · Chalong & Ao Po',
    titleRu: 'Приватный катамаран к Коралловому острову и закатные чартеры',
    titleEn: 'Private catamaran to Coral Island & sunset charters',
    priceRu: 'от 17 900 ฿ · до 15 гостей',
    priceEn: 'from 17,900 ฿ · up to 15 guests',
    ctaRu: 'Выбрать яхту',
    ctaEn: 'Choose yacht',
  },
  tours: {
    image: '/demo/c08.webp',
    kickerRu: 'Морские и природные маршруты',
    kickerEn: 'Islands & nature programmes',
    titleRu: 'Пхи-Пхи и бухта Майя, дайвинг у Рача-Яй, слоны на канопи-тропе',
    titleEn: 'Phi Phi & Maya Bay, Racha Yai diving, elephant canopy walk',
    priceRu: 'от 1 900 ฿ · за гостя',
    priceEn: 'from 1,900 ฿ · per guest',
    ctaRu: 'Смотреть туры',
    ctaEn: 'Browse tours',
  },
  restaurants: {
    image: '/bang/dining/catch-beach-club.webp',
    kickerRu: 'Пляжные клубы и ужины · Бангтао и Лагуна',
    kickerEn: 'Beach clubs & dining · Bangtao & Laguna',
    titleRu: 'Catch Beach Club, Baan Talay и лучшие столы у моря',
    titleEn: 'Catch Beach Club, Baan Talay & beachfront dining',
    priceRu: 'Бронь стола · 07:30–00:00',
    priceEn: 'Table booking · 07:30–00:00',
    ctaRu: 'Выбрать ресторан',
    ctaEn: 'Pick restaurant',
  },
  shows: {
    image: '/demo/c09.webp',
    kickerRu: 'Вечерние шоу, гольф и спа',
    kickerEn: 'Evening shows, golf & spa',
    titleRu: 'Вечернее кабаре, гольф 18 лунок и тайский массаж в Старом городе',
    titleEn: 'Evening cabaret, 18-hole golf & Old Town Thai spa',
    priceRu: 'от 400 ฿ · запись онлайн',
    priceEn: 'from 400 ฿ · direct booking',
    ctaRu: 'Открыть',
    ctaEn: 'Explore',
  },
  transfers: {
    image: '/demo/c01.webp',
    kickerRu: 'Трансфер · аэропорт HKT и весь остров',
    kickerEn: 'Airport HKT & island transfers',
    titleRu: 'Встреча в аэропорту Пхукета → Банг-Тао, Камала, Раваи',
    titleEn: 'Phuket Airport pickup → Bang Tao, Kamala, Rawai',
    priceRu: 'от 750 ฿ · минивэн от 1 050 ฿',
    priceEn: 'from 750 ฿ · van from 1,050 ฿',
    ctaRu: 'Рассчитать',
    ctaEn: 'Estimate fare',
  },
  'car-rental': {
    image: '/demo/p04.webp',
    kickerRu: 'Авто и байки · подача в HKT и к дому',
    kickerEn: 'Cars & scooters · HKT or hotel delivery',
    titleRu: 'Toyota Yaris Ativ с выдачей в аэропорту и Honda Click 125i',
    titleEn: 'Toyota Yaris Ativ at HKT & Honda Click 125i scooters',
    priceRu: 'авто от 950 ฿ · байк от 300 ฿ / сут',
    priceEn: 'cars from 950 ฿ · bikes from 300 ฿ / day',
    ctaRu: 'Подобрать',
    ctaEn: 'Choose vehicle',
  },
  'fast-track': {
    image: '/demo/c24.webp',
    kickerRu: 'Аэропорт Пхукета · VIP-коридор',
    kickerEn: 'Phuket Airport · VIP corridor',
    titleRu: 'Fast Track на прилёте и вылете в аэропорту HKT без очередей',
    titleEn: 'Fast Track arrival & departure at HKT without queues',
    priceRu: 'Встреча у рукава · паспортный контроль',
    priceEn: 'Gate meet & priority immigration',
    ctaRu: 'Оформить',
    ctaEn: 'Book Fast Track',
  },
  flowers: {
    image: '/bang/flowers/sensational-love.webp',
    kickerRu: 'Доставка цветов · Бангтао и Пхукет',
    kickerEn: 'Flower delivery · Bangtao & island-wide',
    titleRu: 'Свежие букеты Sensational Love и Papaya Pop с открыткой',
    titleEn: 'Fresh Sensational Love & Papaya Pop bouquets with card',
    priceRu: 'от 1 500 ฿ · доставка день в день',
    priceEn: 'from 1,500 ฿ · same-day delivery',
    ctaRu: 'Выбрать букет',
    ctaEn: 'Choose bouquet',
  },
  cleaning: {
    image: '/demo/c00.webp',
    kickerRu: 'Дом и семья на Пхукете',
    kickerEn: 'Home & family care in Phuket',
    titleRu: 'Уборка квартир со средствами и вечерняя няня для детей',
    titleEn: 'Home cleaning with supplies & evening babysitter',
    priceRu: 'от 300 ฿ / ч · выезд от 800 ฿',
    priceEn: 'from 300 ฿ / hr · min 800 ฿',
    ctaRu: 'Заказать',
    ctaEn: 'Request',
  },
};

export function Suggestions({
  items,
  services,
  tours,
  search,
  only,
}: {
  items: Record<'homes' | 'services' | 'experiences', string[]>;
  services: CatalogOffering[];
  tours: CatalogOffering[];
  search: (group: 'services' | 'experiences', query: string) => void;
  only?: 'experiences' | 'services';
}) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const ctx = useContext(BrowseContext);
  const state = useContext(CatalogState);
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
                .filter((n) => !picks.some((o) => o.verticalId === n[5]))
            : [];

        return (
          <div key={group} className="empty:hidden min-w-0">
            <HomeRail
              id={group}
              title={
                experiences
                  ? t('Популярные впечатления', 'Popular experiences')
                  : t('Востребованные услуги', 'Popular services')
              }
              subtitle={
                experiences
                  ? t(
                      'Чартеры яхт, морские экскурсии, пляжные клубы и вечерние программы',
                      'Private catamarans, island day trips, beach clubs & evening shows'
                    )
                  : t(
                      'Встреча в аэропорту, аренда авто и скутеров, Fast Track, цветы и быт',
                      'Airport pickup, car & scooter rental, Fast Track, flowers & home care'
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
                    <span className="mt-auto pt-1.5 flex items-center justify-between gap-2 text-sm tabular-nums">
                      <span className="font-bold text-brand">
                        {formatPrice(o.priceAmount)}
                      </span>
                      <span className="text-xs font-semibold text-brand">
                        {t('Подробнее', 'Details')} →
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
                        <span className="font-bold text-brand">
                          {showcase
                            ? t(showcase.priceRu, showcase.priceEn)
                            : t('Прямой заказ', 'Direct request')}
                        </span>
                        <span className="text-xs font-semibold text-brand whitespace-nowrap">
                          {showcase
                            ? t(showcase.ctaRu, showcase.ctaEn)
                            : t('Открыть раздел', 'Browse category')}{' '}
                          →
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
