import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  niches,
  monthly,
  type Hub,
  type Niche,
} from '../domain/marketHubs';

type Props = { open: (id: Hub | Niche) => void };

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

  const rows: Niche[] = hub
    ? [...niches.filter((n) => n[0] === hub), ...(hub === 'stays' ? [monthly] : [])]
    : ['transfers', 'car-rental', 'cleaning', 'tours', 'fast-track', 'visas'].flatMap(
        (slug): Niche[] => niches.filter((n) => n[1] === slug)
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
              className={`group/item w-full min-h-11 px-3 py-2 rounded-ctl flex items-center justify-between gap-2 text-left text-sm transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-brand-50 text-brand font-semibold'
                  : 'text-ink font-medium hover:bg-brand-50/70 hover:text-brand'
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
              'min-h-11 text-xs sm:text-sm font-semibold rounded-ctl overflow-hidden transition-colors cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand ' +
              (hub
                ? 'flex flex-col items-center gap-1.5 p-1 pb-2 border shrink-0 snap-start w-28 sm:w-32 text-center '
                : 'py-2 px-2 border flex flex-wrap gap-1 justify-center items-center text-center ') +
              (isSelected
                ? 'bg-brand text-white border-brand shadow-xs'
                : 'bg-white text-ink border-line hover:border-brand/50 hover:bg-brand-50/60 hover:text-brand')
            }
          >
            {hub && (
              <img
                src={'/demo/' + n[6] + '.webp'}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full aspect-[3/2] rounded-ctl object-cover shrink-0"
              />
            )}
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export default function MarketplaceGrid({
  children,
}: {
  open?: (id: Hub | Niche) => void;
  children?: ReactNode;
  concierge?: () => void;
  onOpenSos?: () => void;
}) {
  return (
    <section className="home-sections flex flex-col gap-7 md:gap-9">
      {children}
    </section>
  );
}
