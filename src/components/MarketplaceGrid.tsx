import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import {
  BookOpenCheck,
  BrushCleaning,
  Building2,
  CalendarRange,
  Car,
  Check,
  ChevronRight,
  Compass,
  Drama,
  Flower2,
  House,
  KeyRound,
  LifeBuoy,
  PlaneLanding,
  Ship,
  Utensils,
  type LucideIcon,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  niches,
  monthly,
  type Hub,
  type Niche,
} from '../domain/marketHubs';

type Props = { open: (id: Hub | Niche) => void };

const NICHE_ICONS: Record<string, LucideIcon> = {
  rentals: House,
  monthly: CalendarRange,
  'new-developments': Building2,
  resale: KeyRound,
  yachts: Ship,
  tours: Compass,
  restaurants: Utensils,
  shows: Drama,
  transfers: PlaneLanding,
  'car-rental': Car,
  flowers: Flower2,
  cleaning: BrushCleaning,
  'fast-track': PlaneLanding,
  visas: BookOpenCheck,
};

export function NicheLinks({
  open,
  hub,
  active,
  menu = false,
}: Props & { hub?: Hub; active?: string; menu?: boolean }) {
  const { t } = useLanguage();
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const rail = nav.current;
    const el = rail?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (rail && el && !menu) {
      rail.scrollLeft +=
        el.getBoundingClientRect().left -
        rail.getBoundingClientRect().left -
        (rail.clientWidth - el.offsetWidth) / 2;
    }
  }, [active, menu]);

  const rows = hub
    ? [...niches.filter((n) => n[0] === hub), ...(hub === 'stays' ? [monthly] : [])]
    : ['transfers', 'car-rental', 'cleaning', 'tours', 'fast-track', 'visas'].flatMap((slug) =>
        niches.filter((n) => n[1] === slug)
      );

  return (
    <nav
      ref={nav}
      aria-label={
        hub
          ? menu
            ? t('Разделы каталога', 'Categories')
            : t('Подборки каталога', 'Collections')
          : t('Быстрый выбор', 'Quick access')
      }
      className={
        menu
          ? 'grid gap-0.5'
          : hub
            ? 'flex gap-2 mb-3 overflow-x-auto snap-x py-1 sm:flex-wrap'
            : 'grid grid-cols-3 md:grid-cols-6 gap-2'
      }
    >
      {rows.map((n) => {
        const isSelected = active === n[1];
        const label =
          n[1] === 'rentals'
            ? t('Посуточная аренда', 'Nightly rentals')
            : t(n[2], n[3]);

        if (menu) {
          return (
            <button
              type="button"
              key={n[1]}
              aria-pressed={isSelected}
              onClick={() => open(n)}
              className={`group/item w-full min-h-11 px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-teal-50 text-brand font-semibold'
                  : 'text-ink font-medium hover:bg-teal-50/70 hover:text-brand'
              }`}
            >
              <span className="min-w-0">{label}</span>
              {isSelected ? (
                <Check className="size-4 shrink-0 text-brand" aria-hidden="true" />
              ) : (
                <ChevronRight
                  className="size-3.5 shrink-0 text-muted/45 group-hover/item:text-brand transition-colors"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        }

        return (
          <button
            type="button"
            key={n[1]}
            aria-pressed={isSelected}
            onClick={() => open(n)}
            className={
              'min-h-11 text-xs sm:text-sm font-semibold rounded-xl overflow-hidden transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ' +
              (hub
                ? 'flex flex-col items-center gap-1.5 p-1 pb-2 border shrink-0 snap-start w-28 sm:w-32 text-center '
                : 'py-2 px-2 border flex flex-wrap gap-1 justify-center items-center text-center ') +
              (isSelected
                ? 'bg-brand text-white border-brand shadow-xs'
                : 'bg-white text-ink border-line hover:border-brand/50 hover:bg-teal-50/60 hover:text-brand')
            }
          >
            {hub && (
              <img
                src={'/demo/' + n[6] + '.webp'}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full aspect-[3/2] rounded-lg object-cover shrink-0"
              />
            )}
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}

const POPULAR_RAIL_ORDER = [
  'rentals',
  'monthly',
  'yachts',
  'transfers',
  'car-rental',
  'tours',
  'restaurants',
  'new-developments',
  'resale',
  'shows',
  'flowers',
  'fast-track',
  'visas',
  'cleaning',
] as const;

export default function MarketplaceGrid({
  open,
  children,
  concierge,
  onOpenSos,
}: Props & { children?: ReactNode; concierge: () => void; onOpenSos?: () => void }) {
  const { t } = useLanguage();

  const popularNiches: Niche[] = POPULAR_RAIL_ORDER.flatMap((slug): Niche[] =>
    slug === 'monthly'
      ? [monthly]
      : niches.filter((n) => n[1] === slug)
  );

  return (
    <section className="home-sections flex flex-col gap-6 md:gap-8">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-subhead text-muted">
            {t('Популярные категории на Пхукете', 'Popular categories in Phuket')}
          </h2>
          <button
            type="button"
            onClick={concierge}
            className="min-h-11 text-xs sm:text-sm font-semibold text-brand hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{t('Все жизненные ситуации', 'All island guides & help')}</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        <nav
          data-popular-categories
          aria-label={t('Быстрый выбор', 'Popular categories')}
          className="flex gap-2 overflow-x-auto snap-x pb-1.5"
        >
          {popularNiches.map((n) => {
            const slug = n[1];
            const Icon = NICHE_ICONS[slug] || Compass;
            const label =
              slug === 'rentals'
                ? t('Посуточная аренда', 'Nightly stays')
                : slug === 'monthly'
                  ? t('На месяц+', 'Monthly stays')
                  : t(n[2], n[3]);
            return (
              <button
                key={slug}
                type="button"
                data-popular-niche={slug}
                onClick={() => open(n)}
                className="group min-h-12 px-3.5 py-2 rounded-2xl bg-white border border-line hover:border-brand/55 hover:bg-teal-50/45 text-ink hover:text-brand shrink-0 snap-start inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="w-8 h-8 rounded-xl bg-mist group-hover:bg-teal-50 text-brand grid place-items-center shrink-0 transition-colors">
                  <Icon className="w-4 h-4" strokeWidth={1.8} />
                </span>
                <span className="text-xs sm:text-sm font-semibold">
                  {label}
                </span>
              </button>
            );
          })}

          {onOpenSos && (
            <button
              type="button"
              data-popular-niche="sos"
              onClick={onOpenSos}
              className="group min-h-12 px-3.5 py-2 rounded-2xl bg-[#FDECEC]/65 border border-danger/25 hover:border-danger hover:bg-[#FDECEC] text-danger shrink-0 snap-start inline-flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="w-8 h-8 rounded-xl bg-white text-danger grid place-items-center shrink-0">
                <LifeBuoy className="w-4 h-4" strokeWidth={1.9} />
              </span>
              <span className="text-xs sm:text-sm font-semibold">
                {t('Экстренная помощь SOS', 'Emergency SOS')}
              </span>
            </button>
          )}
        </nav>
      </div>

      {children}
    </section>
  );
}
