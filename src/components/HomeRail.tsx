import { baht } from '../domain/thb';
import {areaLabel} from '../domain/areaNames';
import { responsive } from '../utils/responsiveImage';
import { Children, useRef, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { useProjects } from './ProjectDirectory';
import { configuredHomes } from '../domain/configuredHomes';
import { useStock } from './StockStore';
import { destinationDay } from '../domain/destinationClock';
import { commonAreas } from '../data/commonAreas';
import { publishedPrice } from '../domain/catalogPresentation';
import { CardImage } from './CardImage';
import { rentable } from '../domain/homeStays';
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
      el.scrollBy({ left: dir * (el.firstElementChild.clientWidth + 16) });
  }

  return (
    <section className="min-w-0 space-y-4" aria-label={title} data-shelf={id}>
      <div className="flex items-end gap-3">
        <div className="flex-1 min-w-0 space-y-1">
          <h2 className="text-section text-ink">{title}</h2>
          {subtitle && (
            <p className="text-sm text-muted">{subtitle}</p>
          )}
        </div>
        {all && (
          <button
            className="inline-flex min-h-11 items-center gap-1 text-ocean hover:text-brand text-sm font-semibold hover:underline shrink-0 cursor-pointer"
            type="button"
            onClick={all}
          >
            <span>{t('Все', 'All')}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        )}
        {count > 3 &&
          [-1, 1].map((d) => (
            <button
              key={d}
              type="button"
              className="hidden md:grid size-11 place-items-center border border-line bg-field hover:border-ocean rounded-full text-ink cursor-pointer shrink-0"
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

type RentalsProps = {
  projects: PropertyComplex[];
  region: string;
  open: (key: string) => void;
  all: () => void;
};

/** Residences for rent in one region, each with its photo, contents and the lowest price we can stand behind. */
function useHomeRentals(projects: PropertyComplex[], region: string) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const stock = useStock();
  const units = configuredHomes(stock);
  const rows = useProjects(region, projects).filter((r) => rentable(r, region));
  if (region === 'phuket') {
    // Featured only if present and visible in the city's existing rental inventory.
    rows.sort((a, b) => Number(b.id === LAYANTARA_ID) - Number(a.id === LAYANTARA_ID));
  }
  const groups = rows.map((r) => units.filter((u) => u.project === r.id));

  const unitMinNightlyThb = (unitId: string): number | null => {
    const today = destinationDay('phuket');
    const rates = stock[unitId]?.rates?.filter((r) => r.until > today);
    if (!rates || !rates.length) return null;
    const minVal = Math.min(...rates.map((r) => r.value).filter((v) => v > 0));
    return Number.isFinite(minVal) ? Math.round(minVal / 100) : null;
  };

  return rows.map((r, i) => {
          const photo =
            commonAreas(r.id)[0] ||
            (r.id === LAYANTARA_ID
              ? '/bang/layantara/2gd-1.jpg'
              : r.image);
          const groupRates = groups[i]
            .map((u) => unitMinNightlyThb(u.id))
            .filter((v): v is number => v !== null);
          const minGroupThb = groupRates.length
            ? Math.min(...groupRates)
            : null;
          const groupMonths = groups[i]
            .map((u) => stock[u.id]?.monthly ?? 0)
            .filter((v) => v > 0);
          const minMonthThb = groupMonths.length ? Math.min(...groupMonths) / 100 : null;

          const priceNode = minGroupThb ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                {t('от ', 'From ')}{baht(minGroupThb*100)}
              </span>
              <span className="font-normal text-muted text-xs">
                {t(' / ночь', ' / night')}
              </span>
            </>
          ) : minMonthThb ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                {t('от ', 'From ')}{baht(minMonthThb*100)}
              </span>
              <span className="font-normal text-muted text-xs">
                {t(' / мес', ' / mo')}
              </span>
            </>
          ) : publishedPrice(r.p?.minPricePerNight) ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                {t('от ', 'From ')}{formatPrice(r.p!.minPricePerNight)}
              </span>
              <span className="font-normal text-muted text-xs">
                {t(' / ночь', ' / night')}
              </span>
            </>
          ) : publishedPrice(r.p?.minPricePerMonth) ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                {t('от ', 'From ')}{formatPrice(r.p!.minPricePerMonth)}
              </span>
              <span className="font-normal text-muted text-xs">
                {t(' / мес', ' / mo')}
              </span>
            </>
          ) : (
            <span className="font-bold text-brand">
              {t('Посуточно и месяц+', 'Nightly & monthly')}
            </span>
          );

          const inventoryLabel = groups[i].length
            ? `${t('Квартир', 'Apartments')}: ${groups[i].length}`
            : r.id === LAYANTARA_ID
              ? t('Виллы с бассейном', 'Pool villas')
              : '';

          return { row: r, photo, priceNode, inventoryLabel, homes: groups[i] };
  });
}

export function HomeRentals({ projects, region, open, all }: RentalsProps) {
  const { t } = useLanguage();
  const rows = useHomeRentals(projects, region);
  return (
      <HomeRail
        id="rentals"
        title={t('Жильё в аренду', 'Homes for rent')}
        subtitle={t(
          'Виллы и квартиры по дням и помесячно. Даты и цену подтверждает команда на Пхукете.',
          'Villas and apartments by the night or month. Our Phuket team confirms dates and price.'
        )}
        all={all}
      >
        {rows.map(({ row: r, photo, priceNode, inventoryLabel }) => {
          return (
            <button
              type="button"
              key={r.key}
              onClick={() => open(r.id)}
              className="text-left flex flex-col h-full cursor-pointer"
            >
              <CardImage
                {...(photo ? responsive(photo, '(min-width: 1024px) 420px, 80vw') : { src: undefined })}
                alt={r.title}
                overlay={
                  r.area ? (
                    <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
                      {areaLabel(r.area,t)}
                    </span>
                  ) : undefined
                }
              />
              <span className="p-4 flex flex-col gap-2 grow w-full">
                <span className="space-y-1">
                  <strong className="block text-base font-semibold text-ink leading-snug line-clamp-2">
                    {r.title}
                  </strong>
                  {inventoryLabel && (
                    <span className="block text-sm text-muted">
                      {inventoryLabel}
                    </span>
                  )}
                </span>
                <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
                  <span className="min-w-0 truncate">{priceNode}</span>
                  <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">
                    {r.id === LAYANTARA_ID
                      ? t('Смотреть виллы', 'View villas')
                      : t('Смотреть', 'View home')}{' '}
                    →
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </HomeRail>
  );
}

/** The Phuket home shows three residences, ours first. The rest is one tap away. */
export function HomeStays({ projects, region, open, all }: RentalsProps) {
  const { t } = useLanguage();
  const rows = useHomeRentals(projects, region)
    .sort((a, b) => Number(b.row.id === LAYANTARA_ID) - Number(a.row.id === LAYANTARA_ID) || b.homes.length - a.homes.length)
    .slice(0, 3);
  if (!rows.length) return null;
  return (
    <section data-shelf="rentals" aria-labelledby="home-stays" className="space-y-6 sm:space-y-9">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="home-stays" className="text-home text-ink">{t('Жильё, которое наша команда знает лично', 'Stay somewhere our team knows')}</h2>
        <button type="button" data-all-rentals onClick={all} className="min-h-11 text-base font-semibold text-ocean hover:underline cursor-pointer">
          {t('Всё жильё в аренду', 'All homes for rent')}
        </button>
      </div>
      <div className="grid gap-8 md:grid-cols-3 md:gap-6">
        {rows.map(({ row, photo, priceNode, homes }) => {
          // An apartment as it looks inside beats a rendering of the building; one that is also for sale has its own place below.
          const cover = (homes.find((h) => !h.sale) ?? homes[0])?.images[0];
          const beach = homes.length && homes.every((h) => h.beach === homes[0].beach) && homes[0].beach ? homes[0].beach : 0;
          const facts = [
            row.id === LAYANTARA_ID
              ? t('Виллы с бассейном, 2 или 3 спальни', 'Pool villas, 2 or 3 bedrooms')
              : homes.length > 0 && `${t('Квартир', 'Apartments')}: ${homes.length}`,
            beach > 0 && beach < 1000 && beach + t(' м до пляжа', ' m from the beach'),
            row.area && areaLabel(row.area, t),
          ].filter(Boolean);
          const src = cover != null ? `/bang/apartments/${cover}.webp` : photo;
          return (
            <button key={row.key} type="button" data-home-stay={row.id} onClick={() => open(row.id)} className="group flex flex-col gap-3.5 text-left cursor-pointer">
              <CardImage
                {...(src ? responsive(src, '(min-width: 768px) 420px, 100vw') : { src: undefined })}
                alt={row.title}
                aspectClass="h-[250px] md:h-[340px] lg:h-[420px]"
                containerClassName="rounded-sheet"
                className={cover != null ? 'object-[center_65%]' : ''}
              />
              <span className="space-y-1">
                <strong className="block text-panel text-ink group-hover:underline">{row.title}</strong>
                <span className="block text-base text-muted">{facts.join(' · ')}</span>
                <span className="block text-base text-ink">{priceNode}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
