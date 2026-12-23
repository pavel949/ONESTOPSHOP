import {areaLabel} from '../domain/areaNames';
import { responsive } from '../utils/responsiveImage';
import { Children, useRef, type ReactNode } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { useProjects } from './ProjectDirectory';
import { configuredHomes } from '../domain/configuredHomes';
import { useStock } from './StockStore';
import { commonAreas } from '../data/commonAreas';
import { publishedPrice } from '../domain/catalogPresentation';
import { CardImage } from './CardImage';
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
        title={t('Жильё в аренду', 'Homes for rent')}
        subtitle={t(
          'Проверенные виллы и апартаменты на Пхукете с поддержкой команды.',
          'Verified villas and apartments across Phuket with direct local support.'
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

          const priceNode = minGroupThb ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                THB {minGroupThb.toLocaleString(locale)}
              </span>
              <span className="font-normal text-muted text-xs">
                {t(' / ночь', ' / night')}
              </span>
            </>
          ) : publishedPrice(r.p?.minPricePerNight) ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                {formatPrice(r.p!.minPricePerNight)}
              </span>
              <span className="font-normal text-muted text-xs">
                {t(' / ночь', ' / night')}
              </span>
            </>
          ) : publishedPrice(r.p?.minPricePerMonth) ? (
            <>
              <span className="font-bold text-brand tabular-nums">
                {formatPrice(r.p!.minPricePerMonth)}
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
                      ? t('Виллы', 'View villas')
                      : t('Открыть', 'View home')}{' '}
                    →
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </HomeRail>

      <HomeRail
        id="apartments"
        title={t('Квартиры на Пхукете', 'Apartments in Phuket')}
        subtitle={t(
          'Точные планировки в Бангтао и Найянге',
          'Exact floor plans in Bang Tao and Nai Yang'
        )}
        all={all}
      >
        {featured.map((u) => {
          const minThb = unitMinNightlyThb(u.id);
          const roomLabel = u.bedrooms
            ? `${u.bedrooms} ${t(u.bedrooms === 1 ? 'спальня' : 'спальни', u.bedrooms === 1 ? 'bedroom' : 'bedrooms')}`
            : t('Апартаменты', 'Apartment');
          const areaBadge = u.item.area || 'Bangtao';

          return (
            <a
              key={u.id}
              className="flex flex-col h-full"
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
              <CardImage
                {...responsive('/bang/apartments/' + u.images[0] + '.webp', '(min-width: 1024px) 420px, 80vw')}
                alt={[u.item.name, roomLabel, u.label].filter(Boolean).join(' · ')}
                overlay={
                  <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
                    {areaLabel(areaBadge, t)}
                  </span>
                }
              />
              <span className="p-4 flex flex-col gap-2 grow w-full">
                <span className="space-y-1">
                  <strong className="block text-base font-semibold text-ink leading-snug line-clamp-2">
                    {[u.item.name, roomLabel, u.label].filter(Boolean).join(' · ')}
                  </strong>
                  <span className="block text-sm text-muted">
                    {[
                      u.sqm ? `${u.sqm} ${t('м²', 'm²')}` : '',
                      u.capacity &&
                        `${t('до ', 'up to ')}${u.capacity}${t(' гостей', ' guests')}`,
                      u.beach && `${u.beach}${t(' м до моря', ' m to beach')}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
                  <span className="min-w-0 truncate">
                    {minThb ? (
                      <>
                        <span className="font-bold text-brand tabular-nums">
                          THB {minThb.toLocaleString(locale)}
                        </span>
                        <span className="font-normal text-muted text-xs">
                          {t(' / ночь', ' / night')}
                        </span>
                      </>
                    ) : (
                      <span className="font-bold text-brand">
                        {t('Цена по запросу', 'Price on request')}
                      </span>
                    )}
                  </span>
                  <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">
                    {t('Даты', 'View home')} →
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
