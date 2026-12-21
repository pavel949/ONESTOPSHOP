import { responsive } from '../utils/responsiveImage';
import { Children, useRef, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { useProjects } from './ProjectDirectory';
import { configuredHomes } from '../domain/configuredHomes';
import { useStock } from './StockStore';
import { commonAreas } from '../data/commonAreas';
import { publishedPrice } from '../domain/catalogPresentation';
import type { PropertyComplex } from '../types';

const LAYANTARA_ID = 'layantara-villa-resort';

export function HomeRail({
  id,
  title,
  subtitle,
  all,
  children,
}: {
  id: string;
  title: string;
  subtitle?: string;
  all?: () => void;
  children: ReactNode;
}) {
  const { t } = useLanguage();
  const rail = useRef<HTMLDivElement>(null);
  const count = Children.toArray(children).length;
  if (!count) return null;

  function move(dir: number) {
    const el = rail.current;
    if (el?.firstElementChild)
      el.scrollBy({ left: dir * (el.firstElementChild.clientWidth + 12) });
  }

  return (
    <section className="min-w-0" aria-label={title} data-shelf={id}>
      <div className="flex items-end gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <h2 className="text-section">{title}</h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-muted mt-0.5">{subtitle}</p>
          )}
        </div>
        {all && (
          <button
            className="text-brand text-sm font-semibold min-h-11 hover:underline shrink-0 cursor-pointer"
            type="button"
            onClick={all}
          >
            {t('Все', 'All')} →
          </button>
        )}
        {count > 3 &&
          [-1, 1].map((d) => (
            <button
              key={d}
              type="button"
              className="hidden md:grid size-10 place-items-center border border-line hover:border-brand rounded-full text-brand cursor-pointer shrink-0"
              aria-label={
                d < 0 ? t('Назад', 'Previous') : t('Далее', 'Next')
              }
              onClick={() => move(d)}
            >
              {d < 0 ? (
                <ChevronLeft className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          ))}
      </div>
      <div data-home-rail={id} ref={rail} className="offer-strip">
        {children}
      </div>
    </section>
  );
}

export function HomeRentals({
  projects,
  region,
  open,
  openApartment,
  all,
}: {
  projects: PropertyComplex[];
  region: string;
  open: (key: string) => void;
  openApartment?: (id: string) => void;
  all: () => void;
}) {
  const { t, locale } = useLanguage();
  const { formatPrice } = useCurrency();
  const stock = useStock();
  const units = configuredHomes(stock);
  const rows = useProjects(region, projects).filter(
    (r) =>
      r.visible &&
      r.setting.rent !== false &&
      (r.rent ||
        r.rental ||
        (region === 'phuket' && units.some((u) => u.project === r.id)))
  );
  if (region === 'phuket') {
    // Featured only if present and visible in the city's existing rental inventory.
    rows.sort((a, b) => Number(b.id === LAYANTARA_ID) - Number(a.id === LAYANTARA_ID));
  }
  const groups = rows.map((r) => units.filter((u) => u.project === r.id));
  const featured = region === 'phuket'
    ? units.flatMap((_, i) => groups.map((g) => g[i]).filter(Boolean)).slice(0, 8)
    : [];

  const unitMinNightlyThb = (unitId: string): number | null => {
    const rates = stock[unitId]?.rates;
    if (!rates || !rates.length) return null;
    const minVal = Math.min(...rates.map((r) => r.value).filter((v) => v > 0));
    return Number.isFinite(minVal) ? Math.round(minVal / 100) : null;
  };

  return (
    <>
      <HomeRail
        id="rentals"
        title={t(
          'Курорты и комплексы',
          'Resorts & residences'
        )}
        subtitle={t(
          'Виллы и апартаменты на ваши даты',
          'Villas & apartments for your dates'
        )}
        all={all}
      >
        {rows.map((r, i) => {
          const photo =
            commonAreas(r.id)[0] ||
            (r.id === LAYANTARA_ID
              ? '/bang/layantara/hero.jpg'
              : r.image);
          const groupRates = groups[i]
            .map((u) => unitMinNightlyThb(u.id))
            .filter((v): v is number => v !== null);
          const minGroupThb = groupRates.length
            ? Math.min(...groupRates)
            : null;

          const priceLabel =
            r.id === LAYANTARA_ID
              ? t('Цена на ваши даты', 'Price for your dates')
              : minGroupThb
                ? `${t('от ', 'from ')}${minGroupThb.toLocaleString(locale)} ฿${t(' / ночь', ' / night')}`
                : publishedPrice(r.p?.minNightlyPrice)
                  ? `${t('от ', 'from ')}${formatPrice(r.p!.minNightlyPrice)}${t(' / ночь', ' / night')}`
                  : publishedPrice(r.p?.minMonthlyPrice)
                    ? `${t('от ', 'from ')}${formatPrice(r.p!.minMonthlyPrice)}${t(' / мес', ' / mo')}`
                    : t('Посуточно и месяц+', 'Nightly & monthly');

          const inventoryLabel = groups[i].length
            ? `${t('Квартир', 'Apartments')}: ${groups[i].length}`
            : r.id === LAYANTARA_ID
              ? t('Виллы с бассейном', 'Pool villas')
              : '';

          return (
            <button
              type="button"
              key={r.key}
              onClick={() => open(r.id)}
              className="text-left flex flex-col cursor-pointer"
            >
              {photo && (
                <img
                  {...responsive(photo, '(min-width: 1024px) 420px, 80vw')}
                  loading="lazy"
                  alt=""
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
              )}
              <span className="p-3.5 flex flex-col gap-1 grow w-full">
                <span className="text-xs font-medium text-muted">
                  {[r.area, inventoryLabel].filter(Boolean).join(' · ')}
                </span>
                <strong className="text-sm sm:text-base font-bold text-ink leading-snug">
                  {r.title}
                </strong>
                <span className="mt-auto pt-1.5 flex items-center justify-between gap-2 text-sm tabular-nums">
                  <span className="font-bold text-brand">{priceLabel}</span>
                  <span className="text-xs font-semibold text-brand">
                    {t('Открыть', 'Open')} →
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </HomeRail>

      <HomeRail
        id="apartments"
        title={t('Квартиры, свободные на ваши даты', 'Apartments available for your dates')}
        subtitle={t(
          'Точные планировки в Бангтао и Най-Янге',
          'Exact floor plans in Bangtao and Nai Yang'
        )}
        all={all}
      >
        {featured.map((u) => {
          const minThb = unitMinNightlyThb(u.id);
          const roomLabel = u.bedrooms
            ? `${u.bedrooms} ${t(u.bedrooms === 1 ? 'спальня' : 'спальни', u.bedrooms === 1 ? 'bedroom' : 'bedrooms')}`
            : t('Апартаменты', 'Apartment');

          return (
            <a
              key={u.id}
              className="flex flex-col"
              href={
                '/?tab=stays&dest=phuket&lang=' +
                locale +
                '&apt=' +
                encodeURIComponent(u.id)
              }
              onClick={(e) => {
                if (
                  !openApartment ||
                  e.metaKey ||
                  e.ctrlKey ||
                  e.altKey ||
                  e.shiftKey ||
                  e.button !== 0
                )
                  return;
                e.preventDefault();
                openApartment(u.id);
              }}
            >
              <img
                {...responsive('/bang/apartments/' + u.images[0] + '.webp', '(min-width: 1024px) 420px, 80vw')}
                alt=""
                loading="lazy"
              />
              <span className="p-3.5 flex flex-col gap-1 grow w-full">
                <span className="text-xs font-medium text-muted truncate">
                  {u.item.name} · {u.item.area || 'Bangtao'}
                </span>
                <strong className="text-sm sm:text-base font-bold text-ink leading-snug">
                  {[roomLabel, u.label, u.sqm ? `${u.sqm} ${t('м²', 'm²')}` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </strong>
                <span className="text-xs text-muted">
                  {[
                    u.capacity &&
                      `${t('До ', 'Up to ')}${u.capacity}${t(' гостей', ' guests')}`,
                    u.beach && `${u.beach}${t(' м до моря', ' m to beach')}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                <span className="mt-auto pt-1.5 flex items-center justify-between gap-2 text-sm tabular-nums">
                  <span className="font-bold text-ink">
                    {minThb
                      ? `${t('от ', 'from ')}${minThb.toLocaleString(locale)} ฿${t(' / ночь', ' / night')}`
                      : t('Цена по запросу', 'Price on request')}
                  </span>
                  <span className="text-xs font-semibold text-brand whitespace-nowrap">
                    {t('Даты', 'Dates')} →
                  </span>
                </span>
              </span>
            </a>
          );
        })}
      </HomeRail>
    </>
  );
}
