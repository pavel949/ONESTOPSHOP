import { marketNames } from '../domain/marketCopy';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  hubs,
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

export default function MarketplaceGrid({
  open,
  children,
  concierge,
}: Props & { children?: ReactNode; concierge: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="home-sections flex flex-col gap-6 md:gap-8">
      <nav
        className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4"
        aria-label={t('Маркетплейсы', 'Marketplaces')}
      >
        {[...hubs, { id: 'situations', photo: 'c24', ...marketNames.situations } as const].map(
          (h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => (h.id === 'situations' ? concierge() : open(h.id))}
              aria-label={t(h.ru, h.en)}
              className="group flex flex-col text-left min-w-0 rounded-2xl bg-white border border-line overflow-hidden hover:border-brand/60 transition-colors cursor-pointer focus-visible:outline-brand"
            >
              <img
                className="w-full aspect-[2/1] sm:aspect-[2.8/1] object-cover"
                src={'/demo/' + h.photo + '.webp'}
                referrerPolicy="no-referrer"
                alt=""
              />
              <span className="flex items-center gap-1.5 flex-1 min-w-0 w-full justify-center text-center sm:text-left sm:justify-between py-2.5 px-2 sm:p-3.5">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink group-hover:text-brand transition-colors text-xs sm:text-base">
                    {t(h.ru, h.en)}
                  </span>
                  <span className="hidden sm:block mt-1 text-xs leading-4 text-muted lg:text-sm">
                    {h.id === 'stays'
                      ? t('Отели, квартиры и виллы', 'Hotels, apartments and villas')
                      : h.id === 'situations'
                        ? t('Переезд и срочная помощь', 'Moving and urgent help')
                        : h.id === 'services'
                          ? t('От трансфера до уборки', 'From transfers to cleaning')
                          : t('Яхты, экскурсии и рестораны', 'Yachts, tours and dining')}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-brand opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all hidden lg:block"
                />
              </span>
            </button>
          )
        )}
      </nav>
      {children}
    </section>
  );
}
